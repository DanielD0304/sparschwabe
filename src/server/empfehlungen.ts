// Empfehlungsprogramm (Werbeprämie): Anmeldung der Werbenden, Statusseite, Übersicht und Auszahlung im internen Bereich.
// Prämien entstehen beim Abschluss einer Aktion (statusSetzen in repo.ts). Geld fließt nie über die Website.
import { randomBytes } from "node:crypto";
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import type { Praemie, Werbende, ZahlungsArt } from "@/data/types";
import { ZAHLUNGS_ARTEN } from "@/data/types";
import { aktionPhase, type AktionPhase, berlinTag } from "@/lib/berechnungen";
import { db, type DbOderTx, type Tx } from "./db";
import { aktionen, praemien, werbende } from "./schema";
import { Ablehnung } from "./repo";
import { neueId } from "@/lib/utils";

const CODE_ZEICHEN = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const neuerCode = () => `E-${Array.from(randomBytes(6), (b) => CODE_ZEICHEN[b % CODE_ZEICHEN.length]).join("")}`;
const neuerToken = () => randomBytes(18).toString("base64url");

type WerbendeRow = typeof werbende.$inferSelect;
type PraemieRow = typeof praemien.$inferSelect;

const zuWerbende = (r: WerbendeRow): Werbende => ({ id: r.id, code: r.code, name: r.name, email: r.email, erstellt: r.erstellt.toISOString(), anonymisiertAm: r.anonymisiertAm?.toISOString() ?? null });
const zuPraemie = (r: PraemieRow): Praemie => ({
  id: r.id,
  werbendeId: r.werbendeId,
  aktionCode: r.aktionCode,
  betrag: r.betrag,
  verdientAm: r.verdientAm.toISOString(),
  status: r.ausgezahltAm ? "ausgezahlt" : "offen",
  ausgezahltAm: r.ausgezahltAm,
  auszahlungArt: r.auszahlungArt ?? null,
  ausgezahltVon: r.ausgezahltVonName ?? null,
});

// Anmeldung. Gleiche E-Mail-Adresse → derselbe Eintrag (Code und Statuslink bleiben), damit niemand erfährt, ob es
// die Adresse schon gibt: Die Antwort ist immer gleich, Code und Links kommen nur per Mail.
export async function werbendeAnmelden(daten: { name: string; email: string }): Promise<{ werbende: Werbende; statusToken: string; neu: boolean }> {
  const d = await db();
  const email = daten.email.trim();
  const vorhanden = async () => (await d.select().from(werbende).where(sql`lower(${werbende.email}) = ${email.toLowerCase()} and ${werbende.email} <> ''`))[0];
  const alt = await vorhanden();
  if (alt) return { werbende: zuWerbende(alt), statusToken: alt.statusToken, neu: false };
  for (let versuch = 0; versuch < 5; versuch++) {
    const [row] = await d
      .insert(werbende)
      .values({ id: neueId("w"), code: neuerCode(), statusToken: neuerToken(), name: daten.name.trim(), email, volljaehrigBestaetigtAm: new Date() })
      .onConflictDoNothing()
      .returning();
    if (row) return { werbende: zuWerbende(row), statusToken: row.statusToken, neu: true };
    const gleichzeitig = await vorhanden(); // Doppelklick: gleiche Adresse kam gerade dazwischen
    if (gleichzeitig) return { werbende: zuWerbende(gleichzeitig), statusToken: gleichzeitig.statusToken, neu: false };
  }
  throw new Error("Konnte keinen freien Empfehlungscode finden.");
}

// ---------- Statusseite der werbenden Person (geheimer Link aus der Mail) ----------

// Nur, was die werbende Person wissen muss: Gruppenname, Stand der Aktion, Prämie. Keine Kontaktdaten der Gruppe.
export type EmpfehlungStand = "laeuft" | "abgeschlossen" | "abgesagt";
export type WerbendeStatus = {
  name: string;
  code: string;
  aktionen: { gruppenname: string; stand: EmpfehlungStand; praemie: Pick<Praemie, "betrag" | "status" | "ausgezahltAm"> | null }[];
};

const STAND: Record<AktionPhase, EmpfehlungStand> = {
  vorbereitung: "laeuft",
  sammeln: "laeuft",
  pausiert: "laeuft",
  lieferung: "laeuft",
  abgeschlossen: "abgeschlossen",
  storniert: "abgesagt",
};

export async function ladeWerbendeStatus(token: string): Promise<WerbendeStatus | null> {
  if (!/^[\w-]{20,100}$/.test(token)) return null;
  const d = await db();
  const [w] = await d.select().from(werbende).where(and(eq(werbende.statusToken, token), isNull(werbende.anonymisiertAm)));
  if (!w) return null;
  const [akt, pr] = await Promise.all([
    d.select().from(aktionen).where(eq(aktionen.werbendeId, w.id)).orderBy(asc(aktionen.erstellt)),
    d.select().from(praemien).where(eq(praemien.werbendeId, w.id)),
  ]);
  return {
    name: w.name,
    code: w.code,
    aktionen: akt.map((a) => {
      const p = pr.find((x) => x.aktionCode === a.code);
      return {
        gruppenname: a.gruppenname,
        stand: STAND[aktionPhase({ status: a.status, startDatum: a.startDatum.toISOString(), endDatum: a.endDatum.toISOString() })],
        praemie: p ? { betrag: p.betrag, status: p.ausgezahltAm ? "ausgezahlt" : "offen", ausgezahltAm: p.ausgezahltAm } : null,
      };
    }),
  };
}

// ---------- Interner Bereich ----------

export type EmpfehlungenDaten = {
  werbende: (Werbende & {
    aktionen: { code: string; gruppenname: string; status: string; startDatum: string; endDatum: string }[];
    praemien: Praemie[];
  })[];
  summen: { offen: number; ausgezahlt: number; anzahlOffen: number };
};

export async function ladeEmpfehlungen(): Promise<EmpfehlungenDaten> {
  const d = await db();
  const [w, akt, pr] = await Promise.all([
    d.select().from(werbende).orderBy(desc(werbende.erstellt)),
    d
      .select({ code: aktionen.code, gruppenname: aktionen.gruppenname, status: aktionen.status, startDatum: aktionen.startDatum, endDatum: aktionen.endDatum, werbendeId: aktionen.werbendeId })
      .from(aktionen)
      .where(sql`${aktionen.werbendeId} is not null`)
      .orderBy(asc(aktionen.erstellt)),
    d.select().from(praemien).orderBy(asc(praemien.verdientAm)),
  ]);
  const praemienListe = pr.map(zuPraemie);
  const offen = praemienListe.filter((p) => p.status === "offen");
  return {
    werbende: w.map((x) => ({
      ...zuWerbende(x),
      aktionen: akt
        .filter((a) => a.werbendeId === x.id)
        .map((a) => ({ code: a.code, gruppenname: a.gruppenname, status: a.status, startDatum: a.startDatum.toISOString(), endDatum: a.endDatum.toISOString() })),
      praemien: praemienListe.filter((p) => p.werbendeId === x.id),
    })),
    summen: {
      offen: offen.reduce((s, p) => s + p.betrag, 0),
      ausgezahlt: praemienListe.filter((p) => p.status === "ausgezahlt").reduce((s, p) => s + p.betrag, 0),
      anzahlOffen: offen.length,
    },
  };
}

const DATUM_FORMAT = /^\d{4}-\d{2}-\d{2}$/;

// Auszahlung vermerken (bar oder Überweisung, außerhalb der Website) oder zurücknehmen (datum = null).
export async function praemieAuszahlungSetzen(
  id: string,
  auszahlung: { datum: string; art: ZahlungsArt } | null,
  nutzer: { id: string; name: string },
): Promise<{ praemie: Praemie; vorher: Praemie }> {
  if (auszahlung) {
    if (!DATUM_FORMAT.test(auszahlung.datum) || Number.isNaN(Date.parse(`${auszahlung.datum}T12:00:00Z`))) throw new Ablehnung(400, "Bitte ein gültiges Datum angeben.");
    if (auszahlung.datum > berlinTag()) throw new Ablehnung(400, "Das Datum der Auszahlung liegt in der Zukunft.");
    if (!ZAHLUNGS_ARTEN.includes(auszahlung.art)) throw new Ablehnung(400, "Bitte Bar oder Überweisung wählen.");
  }
  const d = await db();
  return d.transaction(async (tx: Tx) => {
    const [alt] = await tx.select().from(praemien).where(eq(praemien.id, id)).for("update");
    if (!alt) throw new Ablehnung(404, "Diese Prämie gibt es nicht.");
    const [row] = await tx
      .update(praemien)
      .set(
        auszahlung
          ? { ausgezahltAm: auszahlung.datum, auszahlungArt: auszahlung.art, ausgezahltVonId: nutzer.id, ausgezahltVonName: nutzer.name }
          : { ausgezahltAm: null, auszahlungArt: null, ausgezahltVonId: null, ausgezahltVonName: null },
      )
      .where(eq(praemien.id, id))
      .returning();
    return { praemie: zuPraemie(row), vorher: zuPraemie(alt) };
  });
}

// ---------- Löschkonzept ----------

// Werbende ohne offene Prämie und ohne laufende Aktion anonymisieren, wenn die letzte Aktivität (Anmeldung, Abschluss der
// letzten empfohlenen Aktion, letzte Auszahlung) länger als die Löschfrist zurückliegt. Prämien bleiben mit Betrag erhalten.
export async function werbendeLoeschfristAnwenden(grenze: Date, jetzt: Date): Promise<number> {
  const d = await db();
  const kandidaten = await d.select({ id: werbende.id, erstellt: werbende.erstellt }).from(werbende).where(and(isNull(werbende.anonymisiertAm), sql`${werbende.erstellt} <= ${grenze}`));
  if (!kandidaten.length) return 0;
  const ids = kandidaten.map((k) => k.id);
  const [akt, pr] = await Promise.all([
    d.select({ werbendeId: aktionen.werbendeId, status: aktionen.status, abgeschlossenAm: aktionen.abgeschlossenAm }).from(aktionen).where(inArray(aktionen.werbendeId, ids)),
    d.select({ werbendeId: praemien.werbendeId, ausgezahltAm: praemien.ausgezahltAm }).from(praemien).where(inArray(praemien.werbendeId, ids)),
  ]);
  let anzahl = 0;
  for (const { id } of kandidaten) {
    const eigene = akt.filter((a) => a.werbendeId === id);
    const eigenePr = pr.filter((p) => p.werbendeId === id);
    if (eigene.some((a) => a.status !== "abgeschlossen" && a.status !== "storniert")) continue;
    if (eigenePr.some((p) => !p.ausgezahltAm)) continue;
    if (eigene.some((a) => a.abgeschlossenAm && a.abgeschlossenAm > grenze)) continue;
    if (eigenePr.some((p) => new Date(`${p.ausgezahltAm}T12:00:00Z`) > grenze)) continue;
    await werbendeAnonymisieren(d, id, jetzt);
    anzahl++;
  }
  return anzahl;
}

async function werbendeAnonymisieren(d: DbOderTx, id: string, jetzt: Date) {
  await d.update(werbende).set({ name: "Anonymisiert", email: "", statusToken: neuerToken(), anonymisiertAm: jetzt }).where(and(eq(werbende.id, id), isNull(werbende.anonymisiertAm)));
}

// Auskunft und Löschung auf Anfrage (src/server/loeschen.ts).
export async function werbendeZurEmail(tx: DbOderTx, email: string) {
  const rows = await tx.select().from(werbende).where(sql`lower(${werbende.email}) = ${email} and ${werbende.email} <> ''`);
  const pr = rows.length ? await tx.select().from(praemien).where(inArray(praemien.werbendeId, rows.map((r) => r.id))) : [];
  return rows.map((r) => ({ ...zuWerbende(r), praemien: pr.filter((p) => p.werbendeId === r.id).map(zuPraemie) }));
}

export async function werbendeLoeschenZurEmail(tx: Tx, email: string, jetzt = new Date()): Promise<number> {
  const rows = await werbendeZurEmail(tx, email);
  for (const r of rows) await werbendeAnonymisieren(tx, r.id, jetzt);
  return rows.length;
}
