// Datenzugriff: übersetzt zwischen Datenbankzeilen und den Domänentypen aus src/data/types.ts.
import { randomBytes } from "node:crypto";
import { asc, desc, eq, sql } from "drizzle-orm";
import { getProdukt } from "@/data/produkte";
import type { Aktion, AktionStatus, AktionTyp, Bestellposition, Bestellung, Kampagne, Kontaktanfrage, Spur, Teilnehmer } from "@/data/types";
import { aktionKennzahlen, aktionPhase, wegStand } from "@/lib/berechnungen";
import { AKTION_DAUER_TAGE } from "@/lib/brand";
import { neueId, neuerCode } from "@/lib/utils";
import { db } from "./db";
import { aktionen, bestellungen, kampagnen, kontaktanfragen, teilnehmer } from "./schema";

const MAX_TEILNEHMER = 300;

type AktionRow = typeof aktionen.$inferSelect;
type KampagneRow = typeof kampagnen.$inferSelect;
type BestellungRow = typeof bestellungen.$inferSelect;

function zuAktion(r: AktionRow, tn: Teilnehmer[]): Aktion {
  return {
    code: r.code,
    gruppenname: r.gruppenname,
    typ: r.typ,
    plz: r.plz,
    projekt: r.projekt,
    zielbetrag: r.zielbetrag,
    teilnehmerGeplant: r.teilnehmerGeplant,
    teilnehmer: tn,
    status: r.status,
    startDatum: r.startDatum.toISOString(),
    endDatum: r.endDatum.toISOString(),
    kontakt: r.kontakt,
    wegWahl: r.wegWahl ?? {},
  };
}

const zuKampagne = (r: KampagneRow): Kampagne => ({ ...r, start: r.start.toISOString(), ende: r.ende.toISOString(), topVerkaeufer: r.topVerkaeufer ?? null });
const zuBestellung = (r: BestellungRow): Bestellung => ({ ...r, datum: r.datum.toISOString() });

// ---------- Lesen ----------

export async function ladeAktion(code: string): Promise<{ aktion: Aktion; token: string } | null> {
  const d = await db();
  const [row] = await d.select().from(aktionen).where(eq(aktionen.code, code.toUpperCase()));
  if (!row) return null;
  const tn = await d.select({ id: teilnehmer.id, name: teilnehmer.name }).from(teilnehmer).where(eq(teilnehmer.aktionCode, row.code)).orderBy(asc(teilnehmer.erstellt), asc(teilnehmer.id));
  return { aktion: zuAktion(row, tn), token: row.verwaltungsToken };
}

export async function ladeBestellungen(code: string): Promise<Bestellung[]> {
  const d = await db();
  const rows = await d.select().from(bestellungen).where(eq(bestellungen.aktionCode, code.toUpperCase())).orderBy(asc(bestellungen.datum));
  return rows.map(zuBestellung);
}

export async function ladeKampagnen(): Promise<Kampagne[]> {
  const d = await db();
  return (await d.select().from(kampagnen).orderBy(desc(kampagnen.start))).map(zuKampagne);
}

// Admin: alles auf einmal (für die Prototyp-Größenordnung ausreichend).
export async function ladeAlles() {
  const d = await db();
  const [a, t, b, k, kontakt] = await Promise.all([
    d.select().from(aktionen).orderBy(desc(aktionen.erstellt)),
    d.select().from(teilnehmer).orderBy(asc(teilnehmer.erstellt), asc(teilnehmer.id)),
    d.select().from(bestellungen).orderBy(asc(bestellungen.datum)),
    d.select().from(kampagnen).orderBy(desc(kampagnen.start)),
    d.select().from(kontaktanfragen).orderBy(desc(kontaktanfragen.datum)),
  ]);
  const tnProAktion = new Map<string, Teilnehmer[]>();
  for (const x of t) tnProAktion.set(x.aktionCode, [...(tnProAktion.get(x.aktionCode) ?? []), { id: x.id, name: x.name }]);
  return {
    aktionen: a.map((r) => ({ ...zuAktion(r, tnProAktion.get(r.code) ?? []), verwaltungsToken: r.verwaltungsToken })),
    bestellungen: b.map(zuBestellung),
    kampagnen: k.map(zuKampagne),
    kontaktanfragen: kontakt.map((x) => ({ ...x, datum: x.datum.toISOString() })) as Kontaktanfrage[],
  };
}

// ---------- Schreiben ----------

export type NeueAktionDaten = {
  gruppenname: string;
  typ: AktionTyp;
  plz: string;
  projekt: string;
  zielbetrag: number;
  teilnehmerGeplant: number;
  startDatum: Date;
  kontakt: { name: string; email: string; telefon: string };
};

export async function aktionAnlegen(daten: NeueAktionDaten): Promise<{ aktion: Aktion; token: string }> {
  const d = await db();
  const token = randomBytes(18).toString("base64url");
  // Kollisionen sind bei 31^3 Zufallszeichen selten; bei Konflikt einfach neu würfeln.
  for (let versuch = 0; versuch < 5; versuch++) {
    const code = neuerCode(new Set(), daten.gruppenname);
    const [row] = await d
      .insert(aktionen)
      .values({
        code,
        verwaltungsToken: token,
        ...daten,
        status: daten.startDatum.getTime() > Date.now() ? "vorbereitung" : "laufend",
        endDatum: new Date(daten.startDatum.getTime() + AKTION_DAUER_TAGE * 86_400_000),
        wegWahl: {},
      })
      .onConflictDoNothing()
      .returning();
    if (row) return { aktion: zuAktion(row, []), token };
  }
  throw new Error("Konnte keinen freien Aktionscode finden.");
}

export class Ablehnung extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
  }
}

// Mitmachen-Link: Teilnehmende tragen sich selbst mit Namen ein und bekommen ihren persönlichen Link.
export async function teilnehmerEintragen(code: string, name: string): Promise<Teilnehmer> {
  const geladen = await ladeAktion(code);
  if (!geladen) throw new Ablehnung(404, "Diese Aktion gibt es nicht.");
  const phase = aktionPhase(geladen.aktion);
  if (phase !== "sammeln" && phase !== "vorbereitung") throw new Ablehnung(409, "Der Bestellschluss ist vorbei – neue Teilnehmende sind nicht mehr möglich.");
  // Gleicher Name (z. B. Doppelklick, zweites Gerät) → derselbe Eintrag statt einer Dublette
  const vorhanden = geladen.aktion.teilnehmer.find((t) => t.name.toLocaleLowerCase("de") === name.toLocaleLowerCase("de"));
  if (vorhanden) return vorhanden;
  if (geladen.aktion.teilnehmer.length >= MAX_TEILNEHMER) throw new Ablehnung(409, "Diese Aktion hat bereits die maximale Zahl an Teilnehmenden.");
  const d = await db();
  const neu = { id: neueId("t"), aktionCode: geladen.aktion.code, name };
  await d.insert(teilnehmer).values(neu);
  return { id: neu.id, name };
}

export async function bestellungSpeichern(daten: {
  code: string;
  teilnehmerId: string | null;
  besteller: { name: string; email: string };
  positionen: Bestellposition[];
  quelle: "haustuer" | "sammellink";
}): Promise<{ bestellung: Bestellung; aktion: Aktion }> {
  const geladen = await ladeAktion(daten.code);
  if (!geladen) throw new Ablehnung(404, "Diese Aktion gibt es nicht.");
  if (aktionPhase(geladen.aktion) !== "sammeln") throw new Ablehnung(409, "Für diese Aktion werden keine Bestellungen mehr angenommen.");
  if (daten.teilnehmerId && !geladen.aktion.teilnehmer.some((t) => t.id === daten.teilnehmerId)) {
    throw new Ablehnung(400, "Diese Person gehört nicht zur Aktion.");
  }
  if (daten.positionen.some((p) => !getProdukt(p.produktId))) throw new Ablehnung(400, "Unbekanntes Produkt.");
  const d = await db();
  const [row] = await d
    .insert(bestellungen)
    .values({ id: neueId("b"), aktionCode: geladen.aktion.code, teilnehmerId: daten.teilnehmerId, besteller: daten.besteller, positionen: daten.positionen, quelle: daten.quelle })
    .returning();
  return { bestellung: zuBestellung(row), aktion: geladen.aktion };
}

// Kampagnenweg: Wahl nur, wenn die Stufe erreicht und die Spur von der vorherigen Wahl aus erlaubt ist.
export async function wegWaehlen(code: string, abArtikeln: number, spur: Spur) {
  const geladen = await ladeAktion(code);
  if (!geladen) throw new Ablehnung(404, "Diese Aktion gibt es nicht.");
  if (geladen.aktion.status === "abgeschlossen") throw new Ablehnung(409, "Die Aktion ist abgeschlossen.");
  const [best, kamp] = await Promise.all([ladeBestellungen(code), ladeKampagnen()]);
  const stand = wegStand(geladen.aktion, aktionKennzahlen(geladen.aktion, best), kamp);
  const stufe = stand?.stufen.find((s) => s.stufe.abArtikeln === abArtikeln);
  if (!stufe || !stufe.jetztWaehlbar || !stufe.erlaubt.includes(spur)) throw new Ablehnung(409, "Diese Belohnung ist gerade nicht wählbar.");
  const d = await db();
  // jsonb-Merge, damit parallele Wahlen auf verschiedenen Stufen sich nicht überschreiben
  await d
    .update(aktionen)
    .set({ wegWahl: sql`${aktionen.wegWahl} || ${JSON.stringify({ [String(abArtikeln)]: spur })}::jsonb` })
    .where(eq(aktionen.code, geladen.aktion.code));
}

export async function statusSetzen(code: string, status: AktionStatus) {
  const d = await db();
  const [row] = await d.update(aktionen).set({ status }).where(eq(aktionen.code, code.toUpperCase())).returning({ code: aktionen.code });
  if (!row) throw new Ablehnung(404, "Diese Aktion gibt es nicht.");
}

export async function kampagneSpeichern(k: Omit<Kampagne, "id"> & { id?: string }): Promise<Kampagne> {
  const d = await db();
  const werte = { ...k, id: k.id ?? neueId("kamp"), start: new Date(k.start), ende: new Date(k.ende) };
  const [row] = await d
    .insert(kampagnen)
    .values(werte)
    .onConflictDoUpdate({ target: kampagnen.id, set: { ...werte } })
    .returning();
  return zuKampagne(row);
}

export async function kampagneUmschalten(id: string) {
  const d = await db();
  await d.update(kampagnen).set({ aktiv: sql`not ${kampagnen.aktiv}` }).where(eq(kampagnen.id, id));
}

export async function kampagneLoeschen(id: string) {
  const d = await db();
  await d.delete(kampagnen).where(eq(kampagnen.id, id));
}

export async function kontaktSpeichern(k: { name: string; email: string; gruppe: string; nachricht: string }) {
  const d = await db();
  await d.insert(kontaktanfragen).values({ id: neueId("k"), ...k });
}
