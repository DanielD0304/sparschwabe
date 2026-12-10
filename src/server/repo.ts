// Datenzugriff: übersetzt zwischen Datenbankzeilen und den Domänentypen aus src/data/types.ts.
import { randomBytes } from "node:crypto";
import { and, asc, count, desc, eq, inArray, isNull, lt, lte, ne, notInArray, or, sql } from "drizzle-orm";
import { getProdukt, istBestellbar, nurKontaktperson } from "@/data/produkte";
import {
  NOTIZ_TYPEN,
  type Aktion,
  type AktionNotiz,
  type AktionStatus,
  type AktionTyp,
  type BestellAenderung,
  type Bestellposition,
  type Bestellung,
  type Kampagne,
  type Kontaktanfrage,
  type Lieferadresse,
  type NotizTyp,
  type Rechnungsempfaenger,
  type Spur,
  type StartSchritt,
  type Teilnehmer,
} from "@/data/types";
import {
  aktionKennzahlen,
  aktionPhase,
  aktionStatus,
  bestellungAenderbar,
  bestellungVerfallen,
  STATUS_LABEL,
  statusUebergangErlaubt,
  uebergabeMoeglich,
  type UebergabeFeld,
  verlaengerbar,
  VERLAENGERUNG_MAX_TAGE,
  wegStand,
  type AktionPhase,
  gleichePositionen,
  mitPreisen,
} from "@/lib/berechnungen";
import { AKTION_DAUER_TAGE, BESTAETIGUNG_STUNDEN, LIEFERADRESSE_ERINNERUNG_TAGE } from "@/lib/brand";
import { codeNormalisieren, EMPFEHLUNG_CODE, empfehlungGilt, praemieBetrag, praemieHindernis } from "@/lib/empfehlung";
import { gleicheAdresse, lieferadressePruefen } from "@/lib/lieferadresse";
import { START_ASSISTENT_STATUS, startSchrittAbhakbar } from "@/lib/startAssistent";
import { rechnungsempfaengerPruefen } from "@/lib/rechnungsempfaenger";
import { neueId, neuerCode } from "@/lib/utils";
import { db, type DbOderTx, type Tx } from "./db";
import { passwortFehler, passwortHashen, passwortPruefen } from "./passwort";
import { adminNutzer, aktionen, aktionNotizen, bestellungen, kampagnen, kontaktanfragen, praemien, rechnungen, teilnehmer, werbende } from "./schema";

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
    volljaehrigBestaetigtAm: r.volljaehrigBestaetigtAm?.toISOString() ?? null,
    schulleitungBestaetigtAm: r.schulleitungBestaetigtAm?.toISOString() ?? null,
    abgeschlossenAm: r.abgeschlossenAm?.toISOString() ?? null,
    anonymisiertAm: r.anonymisiertAm?.toISOString() ?? null,
    ansprechpartnerId: r.ansprechpartnerId ?? null,
    liefertermin: r.liefertermin ?? null,
    verlaengertAm: r.verlaengertAm?.toISOString() ?? null,
    lieferadresse: r.lieferadresse ?? null,
    rechnungsempfaenger: r.rechnungsempfaenger ?? null,
    startHaken: r.startHaken ?? {},
    werbendeId: r.werbendeId ?? null,
  };
}

const zuKampagne = (r: KampagneRow): Kampagne => ({ ...r, start: r.start.toISOString(), ende: r.ende.toISOString(), topVerkaeufer: r.topVerkaeufer ?? null });
// Ohne Zugriffsschlüssel: der gehört nur der bestellenden Person und steht nur in ihrer Mail.
const zuBestellung = ({ zugriffsToken: _, ...r }: BestellungRow): Bestellung => ({
  ...r,
  datum: r.datum.toISOString(),
  bestaetigtAm: r.bestaetigtAm?.toISOString() ?? null,
  uebergebenAm: r.uebergebenAm?.toISOString() ?? null,
  kassiertAm: r.kassiertAm?.toISOString() ?? null,
});

// Zentrale Regel: Gruppe, Admin und öffentliche Seiten bekommen nur bestätigte Bestellungen (siehe bestellungZaehlt).
const nurBestaetigt = eq(bestellungen.status, "bestaetigt");

// ---------- Lesen ----------

const TEILNEHMER_FELDER = { id: teilnehmer.id, name: teilnehmer.name, schluessel: teilnehmer.schluessel };
const neuerSchluessel = () => randomBytes(18).toString("base64url");

export async function ladeAktion(code: string): Promise<{ aktion: Aktion; token: string } | null> {
  return aktionLesen(await db(), code);
}

// Innerhalb einer Transaktion mit Zeilensperre auf der Aktion: „update“ lässt gleichzeitige Schreiber derselben Aktion
// nacheinander laufen, „share“ verhindert nur, dass die Aktion währenddessen geändert wird (z. B. Status).
async function aktionLesen(d: DbOderTx, code: string, sperre?: "update" | "share"): Promise<{ aktion: Aktion; token: string } | null> {
  const abfrage = d.select().from(aktionen).where(eq(aktionen.code, code.toUpperCase()));
  const [row] = sperre ? await abfrage.for(sperre) : await abfrage;
  if (!row) return null;
  const tn = await d.select(TEILNEHMER_FELDER).from(teilnehmer).where(eq(teilnehmer.aktionCode, row.code)).orderBy(asc(teilnehmer.erstellt), asc(teilnehmer.id));
  return { aktion: zuAktion(row, tn), token: row.verwaltungsToken };
}

export async function ladeBestellungen(code: string, tx?: Tx): Promise<Bestellung[]> {
  const d = tx ?? (await db());
  const rows = await d
    .select()
    .from(bestellungen)
    .where(and(eq(bestellungen.aktionCode, code.toUpperCase()), nurBestaetigt))
    .orderBy(asc(bestellungen.datum));
  return rows.map(zuBestellung);
}

export async function ladeKampagnen(tx?: Tx): Promise<Kampagne[]> {
  const d = tx ?? (await db());
  return (await d.select().from(kampagnen).orderBy(desc(kampagnen.start))).map(zuKampagne);
}

// Admin: alles auf einmal (für die Prototyp-Größenordnung ausreichend).
export async function ladeAlles() {
  const d = await db();
  const [a, t, b, k, kontakt, geaendert] = await Promise.all([
    d.select().from(aktionen).orderBy(desc(aktionen.erstellt)),
    d.select().from(teilnehmer).orderBy(asc(teilnehmer.erstellt), asc(teilnehmer.id)),
    d.select().from(bestellungen).where(nurBestaetigt).orderBy(asc(bestellungen.datum)),
    d.select().from(kampagnen).orderBy(desc(kampagnen.start)),
    d.select().from(kontaktanfragen).orderBy(desc(kontaktanfragen.datum)),
    // Änderungsprotokoll: auch stornierte Bestellungen (die sonst nirgends auftauchen), aber nie unbestätigte
    d
      .select()
      .from(bestellungen)
      .where(and(ne(bestellungen.status, "unbestaetigt"), sql`jsonb_array_length(${bestellungen.aenderungen}) > 0`))
      .orderBy(asc(bestellungen.datum)),
  ]);
  const tnProAktion = new Map<string, Teilnehmer[]>();
  for (const x of t) tnProAktion.set(x.aktionCode, [...(tnProAktion.get(x.aktionCode) ?? []), { id: x.id, name: x.name, schluessel: x.schluessel }]);
  return {
    aktionen: a.map((r) => ({ ...zuAktion(r, tnProAktion.get(r.code) ?? []), verwaltungsToken: r.verwaltungsToken })),
    bestellungen: b.map(zuBestellung),
    kampagnen: k.map(zuKampagne),
    kontaktanfragen: kontakt.map((x): Kontaktanfrage => ({ ...x, datum: x.datum.toISOString(), bearbeitetAm: x.bearbeitetAm?.toISOString() ?? null, wiedervorlage: x.wiedervorlage ?? null })),
    geaenderteBestellungen: geaendert.map(zuBestellung),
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
  // Pflichtbestätigungen (Zeitpunkt): ohne sie lehnt aktionAnlegen ab. Schulleitung nur bei Schulklasse und Abschlussjahrgang.
  volljaehrigBestaetigtAm: Date | null;
  schulleitungBestaetigtAm: Date | null;
  lieferadresse?: Lieferadresse | null; // optional beim Anlegen (Paket 11)
  rechnungsempfaenger?: Rechnungsempfaenger | null; // optional beim Anlegen (Paket 12)
  empfehlungscode?: string; // Empfehlungsprogramm: gilt nur für EMPFEHLUNG_TYPEN, sonst ohne Wirkung
};

export async function aktionAnlegen(daten: NeueAktionDaten): Promise<{ aktion: Aktion; token: string }> {
  if (!daten.volljaehrigBestaetigtAm) throw new Ablehnung(400, "Bitte bestätige, dass du volljährig und Kontaktperson dieser Aktion bist.");
  if (daten.typ !== "verein" && !daten.schulleitungBestaetigtAm) throw new Ablehnung(400, "Bitte bestätige, dass die Schulleitung informiert und einverstanden ist.");
  const d = await db();
  const token = randomBytes(18).toString("base64url");
  const { empfehlungscode, ...werte } = daten;
  const werbendeId = await werbendeZumCode(d, empfehlungscode, daten);
  // Kollisionen sind bei 31^3 Zufallszeichen selten; bei Konflikt einfach neu würfeln.
  for (let versuch = 0; versuch < 5; versuch++) {
    const code = neuerCode(new Set(), daten.gruppenname);
    const [row] = await d
      .insert(aktionen)
      .values({
        code,
        verwaltungsToken: token,
        ...werte,
        werbendeId,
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

// Empfehlungscode → werbende Person. Unbekannte Codes, andere Gruppentypen und Selbstempfehlungen (gleiche E-Mail wie
// die Kontaktperson) verhindern das Anlegen nicht – die Aktion entsteht dann einfach ohne Empfehlung.
async function werbendeZumCode(d: DbOderTx, roh: string | undefined, daten: Pick<NeueAktionDaten, "typ" | "kontakt">): Promise<string | null> {
  const code = codeNormalisieren(roh);
  if (!EMPFEHLUNG_CODE.test(code) || !empfehlungGilt(daten.typ)) return null;
  const [w] = await d.select({ id: werbende.id, email: werbende.email }).from(werbende).where(and(eq(werbende.code, code), isNull(werbende.anonymisiertAm)));
  if (!w || w.email.trim().toLowerCase() === daten.kontakt.email.trim().toLowerCase()) return null;
  return w.id;
}

// Verständlicher Grund, warum gerade nichts angenommen wird (pausiert, abgesagt, Bestellschluss).
function geschlossenText(phase: AktionPhase, was: string): string {
  if (phase === "pausiert") return `Die Aktion ist gerade pausiert – ${was}. Bitte versuch es später noch einmal.`;
  if (phase === "storniert") return `Diese Aktion wurde abgesagt – ${was}.`;
  return `Der Bestellschluss ist vorbei – ${was}.`;
}

export class Ablehnung extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
  }
}

// Mitmachen-Link: Teilnehmende tragen sich selbst mit Namen ein und bekommen ihren persönlichen Link.
// Gleichzeitige Anmeldungen derselben Aktion laufen nacheinander (Sperre auf der Aktion), damit Höchstzahl und
// Namensprüfung stimmen. Der eindeutige Index (aktion_code, lower(name)) sichert zusätzlich gegen Dubletten ab.
export async function teilnehmerEintragen(code: string, name: string): Promise<Teilnehmer> {
  const d = await db();
  return d.transaction(async (tx) => {
    const [row] = await tx.select().from(aktionen).where(eq(aktionen.code, code.toUpperCase())).for("update");
    if (!row) throw new Ablehnung(404, "Diese Aktion gibt es nicht.");
    const phase = aktionPhase(zuAktion(row, []));
    if (phase !== "sammeln" && phase !== "vorbereitung") throw new Ablehnung(409, geschlossenText(phase, "neue Teilnehmende sind nicht mehr möglich"));
    // Gleicher Name (z. B. Doppelklick, zweites Gerät) → derselbe Eintrag statt einer Dublette
    const gleicherName = and(eq(teilnehmer.aktionCode, row.code), sql`lower(${teilnehmer.name}) = lower(${name})`);
    const [vorhanden] = await tx.select(TEILNEHMER_FELDER).from(teilnehmer).where(gleicherName);
    if (vorhanden) return vorhanden;
    const [{ n }] = await tx.select({ n: count() }).from(teilnehmer).where(eq(teilnehmer.aktionCode, row.code));
    if (n >= MAX_TEILNEHMER) throw new Ablehnung(409, "Diese Aktion hat bereits die maximale Zahl an Teilnehmenden.");
    const [neu] = await tx
      .insert(teilnehmer)
      .values({ id: neueId("t"), aktionCode: row.code, name, schluessel: neuerSchluessel() })
      .onConflictDoNothing()
      .returning(TEILNEHMER_FELDER);
    if (neu) return neu;
    // Nur als Rückfall, falls doch jemand ohne Sperre dazwischenkam: bestehenden Eintrag liefern
    const [doch] = await tx.select(TEILNEHMER_FELDER).from(teilnehmer).where(gleicherName);
    if (!doch) throw new Error("Teilnehmer konnte nicht eingetragen werden.");
    return doch;
  });
}

// Jede neue Bestellung gehört zu einer Person: Haustür (Dashboard) über die Teilnehmer-ID, online nur über den Schlüssel
// aus dem persönlichen Link. Ohne gültige Zuordnung wird abgelehnt – sonst wäre unklar, in wessen Tüte die Ware landet.
// Ältere Bestellungen ohne Zuordnung (vor dieser Regel) bleiben erhalten und lassen sich im Dashboard zuordnen.
export const OHNE_PERSON_TEXT =
  "Bestellen geht nur über einen persönlichen Bestell-Link. Bitte nutz den Link, den du von deinem Kind, Enkelkind oder Teammitglied bekommen hast.";

export async function bestellungSpeichern(daten: {
  code: string;
  teilnehmerId?: string | null;
  teilnehmerSchluessel?: string | null;
  besteller: { name: string; email: string };
  positionen: Bestellposition[];
  quelle: "haustuer" | "sammellink";
}): Promise<{ bestellung: Bestellung; aktion: Aktion; zugriffsToken: string }> {
  const d = await db();
  // Prüfen und Speichern in einer Transaktion: Status der Aktion kann sich dazwischen nicht ändern.
  return d.transaction(async (tx) => {
    const geladen = await aktionLesen(tx, daten.code, "share");
    if (!geladen) throw new Ablehnung(404, "Diese Aktion gibt es nicht.");
    const phase = aktionPhase(geladen.aktion);
    if (phase !== "sammeln") {
      throw new Ablehnung(409, phase === "vorbereitung" ? "Die Aktion hat noch nicht begonnen." : geschlossenText(phase, "Bestellungen sind nicht möglich"));
    }
    if (daten.teilnehmerId && !geladen.aktion.teilnehmer.some((t) => t.id === daten.teilnehmerId)) {
      throw new Ablehnung(400, "Diese Person gehört nicht zur Aktion.");
    }
    const teilnehmerId = daten.teilnehmerSchluessel
      ? (geladen.aktion.teilnehmer.find((t) => t.schluessel === daten.teilnehmerSchluessel)?.id ?? null)
      : (daten.teilnehmerId ?? null);
    if (!teilnehmerId) throw new Ablehnung(400, daten.quelle === "sammellink" ? OHNE_PERSON_TEXT : "Wer hat verkauft?");
    if (daten.positionen.some((p) => !getProdukt(p.produktId))) throw new Ablehnung(400, "Unbekanntes Produkt.");
    sortimentPruefen(daten.positionen, [], daten.quelle === "haustuer");
    // Haustür: die Kontaktperson hat die Bestellung selbst erfasst → sofort bestätigt. Sammel-Link: erst nach Mail-Bestätigung.
    const sofort = daten.quelle === "haustuer";
    const [row] = await tx
      .insert(bestellungen)
      .values({
        id: neueId("b"),
        aktionCode: geladen.aktion.code,
        teilnehmerId,
        besteller: daten.besteller,
        positionen: mitPreisen(daten.positionen), // Preis-Snapshot: spätere Katalogänderungen wirken nicht rückwirkend
        quelle: daten.quelle,
        status: sofort ? "bestaetigt" : "unbestaetigt",
        bestaetigtAm: sofort ? new Date() : null,
        zugriffsToken: randomBytes(18).toString("base64url"),
      })
      .returning();
    return { bestellung: zuBestellung(row), aktion: geladen.aktion, zugriffsToken: row.zugriffsToken };
  });
}

// Alte persönliche Links (/s/CODE?t=<Teilnehmer-ID>, vor Paket 06): Schlüssel für die Weiterleitung, solange die Aktion läuft.
export async function schluesselFuerAlteId(code: string, id: string): Promise<string | null> {
  const geladen = await ladeAktion(code);
  if (!geladen) return null;
  const phase = aktionPhase(geladen.aktion);
  if (phase !== "sammeln" && phase !== "vorbereitung") return null;
  return geladen.aktion.teilnehmer.find((t) => t.id === id)?.schluessel ?? null;
}

// ---------- Bestellung über den Zugriffsschlüssel (Link in der Mail an die bestellende Person) ----------

export type BestellZustand = "unbestaetigt" | "bestaetigt" | "storniert" | "verfallen";

async function bestellungPerToken(d: DbOderTx, token: string, sperre?: "update") {
  // Schlüssel sind base64url mit 24 Zeichen (Bestand aus der Migration: 64 Hex-Zeichen) – alles andere gar nicht erst suchen
  if (!/^[\w-]{20,100}$/.test(token)) return null;
  const abfrage = d.select().from(bestellungen).where(eq(bestellungen.zugriffsToken, token));
  const [row] = sperre ? await abfrage.for(sperre) : await abfrage;
  if (!row) return null;
  const geladen = await aktionLesen(d, row.aktionCode, sperre ? "share" : undefined);
  if (!geladen) return null;
  const bestellung = zuBestellung(row);
  const zustand: BestellZustand = bestellungVerfallen(bestellung, geladen.aktion) ? "verfallen" : bestellung.status;
  return { bestellung, aktion: geladen.aktion, zustand };
}

export async function ladeBestellungPerToken(token: string) {
  return bestellungPerToken(await db(), token);
}

// Bestätigung per Klick. „neu“ ist nur beim ersten Mal wahr – nur dann geht die Bestellmail ans Team.
export async function bestellungBestaetigen(token: string): Promise<{ bestellung: Bestellung; aktion: Aktion; neu: boolean }> {
  const d = await db();
  return d.transaction(async (tx) => {
    const gefunden = await bestellungPerToken(tx, token, "update");
    if (!gefunden) throw new Ablehnung(404, "Diese Bestellung haben wir nicht gefunden.");
    const { bestellung, aktion, zustand } = gefunden;
    if (zustand === "bestaetigt") return { bestellung, aktion, neu: false };
    if (zustand === "storniert") throw new Ablehnung(409, "Diese Bestellung wurde storniert.");
    if (zustand === "verfallen") {
      throw new Ablehnung(410, `Der Bestätigungslink ist abgelaufen. Bitte bestell noch einmal über den Bestell-Link, den du von ${aktion.gruppenname} bekommen hast.`);
    }
    const [row] = await tx
      .update(bestellungen)
      .set({ status: "bestaetigt", bestaetigtAm: new Date() })
      .where(and(eq(bestellungen.id, bestellung.id), eq(bestellungen.status, "unbestaetigt")))
      .returning();
    return { bestellung: zuBestellung(row), aktion, neu: true };
  });
}

// ---------- Ändern und Stornieren durch die bestellende Person (bis Bestellschluss) ----------

// Lädt die Bestellung gesperrt und prüft, ob sie noch geändert werden darf (gleiche Regel wie bestellungAenderbar).
async function aenderbareBestellung(tx: Tx, token: string) {
  const gefunden = await bestellungPerToken(tx, token, "update");
  if (!gefunden) throw new Ablehnung(404, "Diese Bestellung haben wir nicht gefunden.");
  const { bestellung, aktion, zustand } = gefunden;
  if (zustand === "storniert") throw new Ablehnung(409, "Diese Bestellung wurde bereits storniert.");
  if (zustand !== "bestaetigt") throw new Ablehnung(409, "Bitte bestätige deine Bestellung zuerst über den Link in deiner E-Mail.");
  if (!bestellungAenderbar(bestellung, aktion)) {
    throw new Ablehnung(409, `Der Bestellschluss ist vorbei. Änderungen bitte direkt mit ${aktion.gruppenname} klären.`);
  }
  return { bestellung, aktion };
}

// Produkte außerhalb des Katalogs (imKatalog: false) sind nicht mehr bestellbar; Produkte „nurKontaktperson“ nur über das
// Dashboard (kontaktperson = true). In einer bestehenden Bestellung darf ihre Menge bleiben oder sinken, aber nicht steigen.
function sortimentPruefen(neu: Bestellposition[], bisher: Bestellposition[] = [], kontaktperson = false) {
  for (const p of neu) {
    const produkt = getProdukt(p.produktId);
    const gesperrt = !istBestellbar(p.produktId) ? "gibt es nicht mehr im Sortiment." : !kontaktperson && produkt && nurKontaktperson(produkt) ? "bestellt nur die Kontaktperson der Gruppe." : null;
    if (!gesperrt) continue;
    const vorher = bisher.find((b) => b.produktId === p.produktId)?.menge ?? 0;
    if (p.menge > vorher) throw new Ablehnung(400, `„${produkt?.name ?? p.produktId}“ ${gesperrt}`);
  }
}

// Ersetzt die Positionen und protokolliert die Änderung. „vorher“ ist null, wenn sich nichts geändert hat (dann auch keine Mails).
export async function bestellungAendern(
  token: string,
  positionen: Bestellposition[],
): Promise<{ bestellung: Bestellung; aktion: Aktion; vorher: Bestellposition[] | null }> {
  if (positionen.length === 0 || positionen.some((p) => !getProdukt(p.produktId))) throw new Ablehnung(400, "Bitte mindestens einen Artikel auswählen.");
  const d = await db();
  return d.transaction(async (tx) => {
    const { bestellung, aktion } = await aenderbareBestellung(tx, token);
    if (gleichePositionen(bestellung.positionen, positionen)) return { bestellung, aktion, vorher: null };
    sortimentPruefen(positionen, bestellung.positionen);
    const nachher = mitPreisen(positionen, bestellung.positionen); // vorhandene Produkte behalten ihren Preis
    const eintrag: BestellAenderung = { zeitpunkt: new Date().toISOString(), art: "geaendert", von: "bestellende", vorher: bestellung.positionen, nachher };
    const [row] = await tx
      .update(bestellungen)
      .set({ positionen: nachher, aenderungen: sql`${bestellungen.aenderungen} || ${JSON.stringify([eintrag])}::jsonb` })
      .where(eq(bestellungen.id, bestellung.id))
      .returning();
    return { bestellung: zuBestellung(row), aktion, vorher: bestellung.positionen };
  });
}

// Storno setzt nur den Status (kein Löschen) – die Bestellung zählt danach nirgends mehr.
export async function bestellungStornieren(token: string): Promise<{ bestellung: Bestellung; aktion: Aktion }> {
  const d = await db();
  return d.transaction(async (tx) => {
    const { bestellung, aktion } = await aenderbareBestellung(tx, token);
    const eintrag: BestellAenderung = { zeitpunkt: new Date().toISOString(), art: "storniert", von: "bestellende", vorher: bestellung.positionen, nachher: null };
    const [row] = await tx
      .update(bestellungen)
      .set({ status: "storniert", aenderungen: sql`${bestellungen.aenderungen} || ${JSON.stringify([eintrag])}::jsonb` })
      .where(eq(bestellungen.id, bestellung.id))
      .returning();
    return { bestellung: zuBestellung(row), aktion };
  });
}

// ---------- Bestellverwaltung durch die Kontaktperson (Dashboard, bis Bestellschluss) ----------
// Den Zugriff (Verwaltungslink oder Admin) prüft die API-Route; hier stehen Phase und Status.

// Für die Bestelltabelle: unbestätigte (noch nicht verfallene) und stornierte Bestellungen. Sie zählen nirgends.
export async function ladeWeitereBestellungen(aktion: Aktion): Promise<Bestellung[]> {
  const d = await db();
  const rows = await d
    .select()
    .from(bestellungen)
    .where(and(eq(bestellungen.aktionCode, aktion.code), ne(bestellungen.status, "bestaetigt")))
    .orderBy(asc(bestellungen.datum));
  return rows.map(zuBestellung).filter((b) => !bestellungVerfallen(b, aktion));
}

// Sperrt die Bestellung (gleiche Reihenfolge wie bestellungPerToken: erst Bestellung, dann Aktion) und prüft den Bestellschluss.
async function verwaltbareBestellung(tx: Tx, code: string, id: string) {
  const [row] = await tx
    .select()
    .from(bestellungen)
    .where(and(eq(bestellungen.id, id), eq(bestellungen.aktionCode, code.toUpperCase())))
    .for("update");
  if (!row) throw new Ablehnung(404, "Diese Bestellung haben wir nicht gefunden.");
  const geladen = await aktionLesen(tx, row.aktionCode, "share");
  if (!geladen) throw new Ablehnung(404, "Diese Bestellung haben wir nicht gefunden.");
  if (aktionPhase(geladen.aktion) !== "sammeln") throw new Ablehnung(409, "Der Bestellschluss ist vorbei – Bestellungen lassen sich nicht mehr ändern.");
  return { aktion: geladen.aktion, bestellung: zuBestellung(row), zugriffsToken: row.zugriffsToken };
}

const protokollieren = (eintrag: BestellAenderung) => sql`${bestellungen.aenderungen} || ${JSON.stringify([eintrag])}::jsonb`;

export type VerwaltungsAenderung = {
  positionen: Bestellposition[];
  teilnehmerId: string | null;
  besteller?: { name: string; email: string }; // wird nur bei Haustür-Bestellungen übernommen
};

// Bearbeiten: Positionen, zugeordnete Person und (Haustür) Name/E-Mail. „eintrag“ ist null, wenn sich nichts geändert hat.
export async function bestellungVerwaltenAendern(
  code: string,
  id: string,
  neu: VerwaltungsAenderung,
): Promise<{ bestellung: Bestellung; aktion: Aktion; eintrag: BestellAenderung | null; zugriffsToken: string }> {
  if (neu.positionen.length === 0 || neu.positionen.some((p) => !getProdukt(p.produktId))) throw new Ablehnung(400, "Bitte mindestens einen Artikel auswählen.");
  const d = await db();
  return d.transaction(async (tx) => {
    const { aktion, bestellung, zugriffsToken } = await verwaltbareBestellung(tx, code, id);
    if (bestellung.status === "storniert") throw new Ablehnung(409, "Diese Bestellung ist storniert.");
    if (bestellung.status !== "bestaetigt") throw new Ablehnung(409, "Bitte bestätige die Bestellung zuerst.");
    if (neu.teilnehmerId && !aktion.teilnehmer.some((t) => t.id === neu.teilnehmerId)) throw new Ablehnung(400, "Diese Person gehört nicht zur Aktion.");
    // Eine Zuordnung lässt sich ändern, aber nicht mehr entfernen (nur Altbestände ohne Person dürfen ohne bleiben)
    if (!neu.teilnehmerId && (bestellung.quelle === "haustuer" || bestellung.teilnehmerId)) throw new Ablehnung(400, "Wer hat verkauft?");
    sortimentPruefen(neu.positionen, bestellung.positionen, true);

    const kunde = bestellung.quelle === "haustuer" && neu.besteller ? neu.besteller : bestellung.besteller;
    const kundeGeaendert = kunde.name !== bestellung.besteller.name || kunde.email !== bestellung.besteller.email;
    const personGeaendert = neu.teilnehmerId !== bestellung.teilnehmerId;
    const positionenGeaendert = !gleichePositionen(bestellung.positionen, neu.positionen);
    const positionen = mitPreisen(neu.positionen, bestellung.positionen); // vorhandene Produkte behalten ihren Preis
    if (!kundeGeaendert && !personGeaendert && !positionenGeaendert) return { bestellung, aktion, eintrag: null, zugriffsToken };

    const eintrag: BestellAenderung = {
      zeitpunkt: new Date().toISOString(),
      art: "geaendert",
      von: "kontaktperson",
      vorher: bestellung.positionen,
      nachher: positionen,
      ...(personGeaendert && { verkauftVon: { vorher: bestellung.teilnehmerId, nachher: neu.teilnehmerId } }),
      ...(kundeGeaendert && { kundeGeaendert: true }),
    };
    const [row] = await tx
      .update(bestellungen)
      .set({ positionen, teilnehmerId: neu.teilnehmerId, besteller: kunde, aenderungen: protokollieren(eintrag) })
      .where(eq(bestellungen.id, bestellung.id))
      .returning();
    return { bestellung: zuBestellung(row), aktion, eintrag, zugriffsToken };
  });
}

// Stornieren durch die Kontaktperson: bestätigte und unbestätigte Bestellungen (z. B. Spaßbestellung). Nichts wird gelöscht.
export async function bestellungVerwaltenStornieren(code: string, id: string): Promise<{ bestellung: Bestellung; aktion: Aktion; warBestaetigt: boolean }> {
  const d = await db();
  return d.transaction(async (tx) => {
    const { aktion, bestellung } = await verwaltbareBestellung(tx, code, id);
    if (bestellung.status === "storniert") throw new Ablehnung(409, "Diese Bestellung ist bereits storniert.");
    if (bestellungVerfallen(bestellung, aktion)) throw new Ablehnung(410, "Diese Bestellung ist verfallen und zählt ohnehin nicht.");
    const eintrag: BestellAenderung = { zeitpunkt: new Date().toISOString(), art: "storniert", von: "kontaktperson", vorher: bestellung.positionen, nachher: null };
    const [row] = await tx
      .update(bestellungen)
      .set({ status: "storniert", aenderungen: protokollieren(eintrag) })
      .where(eq(bestellungen.id, bestellung.id))
      .returning();
    return { bestellung: zuBestellung(row), aktion, warBestaetigt: bestellung.status === "bestaetigt" };
  });
}

// Manuelle Bestätigung einer Sammel-Link-Bestellung (z. B. nach Rückruf). Vermerk im Protokoll: „von Kontaktperson bestätigt“.
export async function bestellungVerwaltenBestaetigen(code: string, id: string): Promise<{ bestellung: Bestellung; aktion: Aktion }> {
  const d = await db();
  return d.transaction(async (tx) => {
    const { aktion, bestellung } = await verwaltbareBestellung(tx, code, id);
    if (bestellung.status === "bestaetigt") throw new Ablehnung(409, "Diese Bestellung ist bereits bestätigt.");
    if (bestellung.status === "storniert") throw new Ablehnung(409, "Diese Bestellung ist storniert.");
    if (bestellungVerfallen(bestellung, aktion)) throw new Ablehnung(410, "Diese Bestellung ist verfallen. Bitte trag sie neu als Haustür-Bestellung ein.");
    const eintrag: BestellAenderung = { zeitpunkt: new Date().toISOString(), art: "bestaetigt", von: "kontaktperson", vorher: bestellung.positionen, nachher: bestellung.positionen };
    const [row] = await tx
      .update(bestellungen)
      .set({ status: "bestaetigt", bestaetigtAm: new Date(), aenderungen: protokollieren(eintrag) })
      .where(eq(bestellungen.id, bestellung.id))
      .returning();
    return { bestellung: zuBestellung(row), aktion };
  });
}

// ---------- Übergabe nach der Lieferung (Paket 13) ----------

// Haken „übergeben“ bzw. „kassiert“ setzen (Zeitpunkt jetzt) oder entfernen. Ein schon gesetzter Haken behält seinen Zeitpunkt.
// Nur bestätigte Bestellungen, nur ab Lieferung und solange die Aktion nicht anonymisiert ist.
export async function uebergabeSetzen(code: string, id: string, feld: UebergabeFeld, erledigt: boolean): Promise<Bestellung> {
  const d = await db();
  return d.transaction(async (tx) => {
    // Gleiche Sperr-Reihenfolge wie verwaltbareBestellung: erst Bestellung, dann Aktion
    const [row] = await tx
      .select()
      .from(bestellungen)
      .where(and(eq(bestellungen.id, id), eq(bestellungen.aktionCode, code.toUpperCase()), nurBestaetigt))
      .for("update");
    if (!row) throw new Ablehnung(404, "Diese Bestellung haben wir nicht gefunden.");
    const geladen = await aktionLesen(tx, row.aktionCode, "share");
    if (!geladen) throw new Ablehnung(404, "Diese Bestellung haben wir nicht gefunden.");
    if (!uebergabeMoeglich(geladen.aktion)) throw new Ablehnung(409, "Abhaken geht erst, wenn die Lieferung bei euch angekommen ist.");
    const spalte = feld === "uebergeben" ? "uebergebenAm" : "kassiertAm";
    const wert = erledigt ? (row[spalte] ?? new Date()) : null;
    if (wert === row[spalte]) return zuBestellung(row);
    const [neu] = await tx.update(bestellungen).set({ [spalte]: wert }).where(eq(bestellungen.id, row.id)).returning();
    return zuBestellung(neu);
  });
}

// ---------- Verwaltungslink erneuern ----------

// Neuer Token; der alte gilt ab sofort nicht mehr.
export async function verwaltungsTokenErneuern(code: string): Promise<{ aktion: Aktion; token: string }> {
  const d = await db();
  const token = randomBytes(18).toString("base64url");
  const [row] = await d.update(aktionen).set({ verwaltungsToken: token }).where(eq(aktionen.code, code.toUpperCase())).returning();
  if (!row) throw new Ablehnung(404, "Diese Aktion gibt es nicht.");
  return { aktion: zuAktion(row, []), token };
}

// „Link verloren?“: nur wenn Aktionscode und E-Mail der Kontaktperson zusammenpassen, sonst null.
// Der Aufrufer antwortet in beiden Fällen gleich, damit niemand erfährt, ob ein Code existiert.
// „darf“ (z. B. Rate-Limit je Aktion) wird nur gefragt, wenn die Angaben stimmen.
export async function verwaltungslinkAnfordern(
  code: string,
  email: string,
  darf: () => Promise<boolean> = async () => true,
): Promise<{ aktion: Aktion; token: string } | null> {
  if (!/^[A-Za-z0-9]{3,12}$/.test(code)) return null;
  const geladen = await ladeAktion(code);
  if (!geladen || geladen.aktion.kontakt.email.trim().toLowerCase() !== email.trim().toLowerCase()) return null;
  if (!(await darf())) return null;
  return verwaltungsTokenErneuern(geladen.aktion.code);
}

// ---------- Anmeldung mit Aktionscode und Passwort (statt Verwaltungslink aus der Mail) ----------

// Setzt oder entfernt (null) das Passwort. Nur über den Verwaltungslink aufrufen – die Route prüft das.
export async function aktionPasswortSetzen(code: string, passwort: string | null): Promise<void> {
  if (passwort !== null) {
    const f = passwortFehler(passwort);
    if (f) throw new Ablehnung(400, f);
  }
  const d = await db();
  const [row] = await d
    .update(aktionen)
    .set({ passwortHash: passwort === null ? null : await passwortHashen(passwort) })
    .where(and(eq(aktionen.code, code.toUpperCase()), isNull(aktionen.anonymisiertAm)))
    .returning({ code: aktionen.code });
  if (!row) throw new Ablehnung(404, "Diese Aktion gibt es nicht.");
}

export async function aktionPasswortGesetzt(code: string): Promise<boolean> {
  const d = await db();
  const [row] = await d.select({ hash: aktionen.passwortHash }).from(aktionen).where(eq(aktionen.code, code.toUpperCase()));
  return !!row?.hash;
}

// Stimmen Code und Passwort, gibt es den aktuellen Verwaltungs-Token zurück, sonst null (gleiche Antwort für alle Fehlerfälle).
export async function mitPasswortAnmelden(code: string, passwort: string): Promise<{ code: string; token: string } | null> {
  const sauber = code.trim().toUpperCase();
  const d = await db();
  const [row] = /^[A-Z0-9]{3,12}$/.test(sauber)
    ? await d.select({ code: aktionen.code, token: aktionen.verwaltungsToken, hash: aktionen.passwortHash, anonym: aktionen.anonymisiertAm }).from(aktionen).where(eq(aktionen.code, sauber))
    : [];
  const passt = await passwortPruefen(passwort, row?.hash);
  return passt && row && !row.anonym ? { code: row.code, token: row.token } : null;
}

// Verfallene unbestätigte Bestellungen löschen (Datensparsamkeit). Gezählt werden sie ohnehin nie.
// Gleiche Regel wie bestellungVerfallen: älter als BESTAETIGUNG_STUNDEN, Bestellschluss vorbei oder Aktion abgeschlossen.
export async function verfalleneBestellungenLoeschen(): Promise<number> {
  const d = await db();
  const grenze = new Date(Date.now() - BESTAETIGUNG_STUNDEN * 3_600_000);
  const geloescht = await d
    .delete(bestellungen)
    .where(
      and(
        eq(bestellungen.status, "unbestaetigt"),
        or(
          lt(bestellungen.datum, grenze),
          sql`${bestellungen.aktionCode} in (${d
            .select({ code: aktionen.code })
            .from(aktionen)
            .where(or(lte(aktionen.endDatum, sql`now()`), notInArray(aktionen.status, ["vorbereitung", "laufend"])))})`,
        ),
      ),
    )
    .returning({ id: bestellungen.id });
  return geloescht.length;
}

// Kampagnenweg: Wahl nur, wenn die Stufe erreicht und die Spur von der vorherigen Wahl aus erlaubt ist.
// Prüfen und Speichern in einer Transaktion mit Sperre, damit gleichzeitige Wahlen jeweils den aktuellen Stand sehen.
export async function wegWaehlen(code: string, abArtikeln: number, spur: Spur) {
  const d = await db();
  await d.transaction(async (tx) => {
    const geladen = await aktionLesen(tx, code, "update");
    if (!geladen) throw new Ablehnung(404, "Diese Aktion gibt es nicht.");
    const phase = aktionPhase(geladen.aktion);
    if (phase === "abgeschlossen") throw new Ablehnung(409, "Die Aktion ist abgeschlossen.");
    if (phase === "storniert") throw new Ablehnung(409, "Diese Aktion wurde abgesagt.");
    // Paket 12: Die gestellte Rechnung enthält die Boni – danach ist der Weg fest (Korrektur nur über Storno durch das Team).
    const [gestellt] = await tx
      .select({ id: rechnungen.id })
      .from(rechnungen)
      .where(and(eq(rechnungen.aktionCode, geladen.aktion.code), eq(rechnungen.art, "rechnung"), eq(rechnungen.status, "gestellt")));
    if (gestellt) throw new Ablehnung(409, "Eure Rechnung ist schon gestellt – die Belohnungen stehen fest. Bitte melde dich bei uns, wenn etwas nicht stimmt.");
    const best = await ladeBestellungen(code, tx);
    const kamp = await ladeKampagnen(tx);
    const stand = wegStand(geladen.aktion, aktionKennzahlen(geladen.aktion, best), kamp);
    const stufe = stand?.stufen.find((s) => s.stufe.abArtikeln === abArtikeln);
    if (!stufe || !stufe.jetztWaehlbar || !stufe.erlaubt.includes(spur)) throw new Ablehnung(409, "Diese Belohnung ist gerade nicht wählbar.");
    // jsonb-Merge, damit Wahlen auf verschiedenen Stufen sich nicht überschreiben
    await tx
      .update(aktionen)
      .set({ wegWahl: sql`${aktionen.wegWahl} || ${JSON.stringify({ [String(abArtikeln)]: spur })}::jsonb` })
      .where(eq(aktionen.code, geladen.aktion.code));
  });
}

// ---------- Ablauf im internen Bereich (Paket 10) ----------

// Lädt die Aktion gesperrt; anonymisierte Aktionen lassen sich nicht mehr ändern.
export async function aenderbareAktion(tx: Tx, code: string) {
  const geladen = await aktionLesen(tx, code, "update");
  if (!geladen) throw new Ablehnung(404, "Diese Aktion gibt es nicht.");
  if (geladen.aktion.anonymisiertAm) throw new Ablehnung(409, "Diese Aktion ist bereits anonymisiert und kann nicht mehr geändert werden.");
  return geladen;
}

// „praemie“: beim Abschluss neu entstandene Prämie (Empfehlungsprogramm), für die Mails an werbende Person und Team.
export type StatusAenderung = { aktion: Aktion; token: string; vorher: AktionStatus; nachher: AktionStatus; praemie: NeuePraemie | null };
export type NeuePraemie = { id: string; betrag: number; werbende: { name: string; email: string; statusToken: string } };

// Status wechseln, nur entlang STATUS_UEBERGAENGE (ausgehend vom tatsächlichen Status, siehe aktionStatus).
// „abgeschlossen“ und „storniert“ starten die Löschfrist (src/server/loeschen.ts). Gleicher Status = keine Änderung.
export async function statusSetzen(code: string, nach: AktionStatus, jetzt = Date.now()): Promise<StatusAenderung> {
  const d = await db();
  return d.transaction(async (tx) => {
    const { aktion, token } = await aenderbareAktion(tx, code);
    const vorher = aktionStatus(aktion, jetzt);
    if (vorher === nach) return { aktion, token, vorher, nachher: nach, praemie: null };
    if (!statusUebergangErlaubt(vorher, nach)) {
      throw new Ablehnung(409, `Von „${STATUS_LABEL[vorher]}“ geht es nicht direkt zu „${STATUS_LABEL[nach]}“.`);
    }
    // Ohne Lieferadresse wissen wir nicht, wohin die Ware geht (Paket 11): dann erst die Adresse eintragen.
    if (nach === "eingekauft" && !aktion.lieferadresse) {
      throw new Ablehnung(409, "Es fehlt noch die Lieferadresse der Kontaktperson. Bitte zuerst eintragen.");
    }
    const ende = nach === "abgeschlossen" || nach === "storniert";
    const [row] = await tx
      .update(aktionen)
      .set({ status: nach, abgeschlossenAm: ende ? new Date(jetzt) : null })
      .where(eq(aktionen.code, aktion.code))
      .returning();
    const neu = zuAktion(row, aktion.teilnehmer);
    // Empfehlungsprogramm: Prämie entsteht mit dem Abschluss; wird der Abschluss zurückgenommen, entfällt sie wieder
    // (nur solange sie noch nicht ausgezahlt ist).
    let praemie: NeuePraemie | null = null;
    if (nach === "abgeschlossen") praemie = await praemieAnlegen(tx, neu, jetzt);
    else if (vorher === "abgeschlossen") await tx.delete(praemien).where(and(eq(praemien.aktionCode, aktion.code), isNull(praemien.ausgezahltAm)));
    return { aktion: neu, token, vorher, nachher: aktionStatus(neu, jetzt), praemie };
  });
}

async function praemieAnlegen(tx: Tx, aktion: Aktion, jetzt: number): Promise<NeuePraemie | null> {
  if (!aktion.werbendeId) return null;
  const [w] = await tx.select().from(werbende).where(eq(werbende.id, aktion.werbendeId));
  const artikel = aktionKennzahlen(aktion, await ladeBestellungen(aktion.code, tx)).artikel;
  const hindernis = praemieHindernis(aktion, w ? { email: w.email, anonymisiertAm: w.anonymisiertAm?.toISOString() ?? null } : null, artikel);
  if (hindernis || !w) return null;
  const betrag = praemieBetrag();
  const [row] = await tx
    .insert(praemien)
    .values({ id: neueId("pr"), werbendeId: w.id, aktionCode: aktion.code, betrag, verdientAm: new Date(jetzt) })
    .onConflictDoNothing()
    .returning();
  return row ? { id: row.id, betrag: row.betrag, werbende: { name: w.name, email: w.email, statusToken: w.statusToken } } : null;
}

// Bestellschluss einmalig um 1–7 Tage verlängern (ab dem bisherigen Bestellschluss), solange noch nicht eingekauft ist.
// Danach nimmt der Sammel-Link wieder Bestellungen an.
export async function bestellschlussVerlaengern(code: string, tage: number, jetzt = Date.now()): Promise<{ aktion: Aktion; token: string; vorher: string }> {
  if (!Number.isInteger(tage) || tage < 1 || tage > VERLAENGERUNG_MAX_TAGE) {
    throw new Ablehnung(400, `Bitte zwischen 1 und ${VERLAENGERUNG_MAX_TAGE} Tagen wählen.`);
  }
  const d = await db();
  return d.transaction(async (tx) => {
    const { aktion, token } = await aenderbareAktion(tx, code);
    if (aktion.verlaengertAm) throw new Ablehnung(409, "Der Bestellschluss wurde schon einmal verlängert.");
    if (!verlaengerbar(aktion, jetzt)) throw new Ablehnung(409, "Verlängern geht nur, solange Bestellungen laufen oder gerade Bestellschluss ist.");
    const neuesEnde = new Date(new Date(aktion.endDatum).getTime() + tage * 86_400_000);
    if (neuesEnde.getTime() <= jetzt) throw new Ablehnung(409, "Der neue Bestellschluss läge in der Vergangenheit. Bitte mehr Tage wählen.");
    const [row] = await tx
      .update(aktionen)
      .set({ endDatum: neuesEnde, verlaengertAm: new Date(jetzt), status: "laufend" })
      .where(eq(aktionen.code, aktion.code))
      .returning();
    return { aktion: zuAktion(row, aktion.teilnehmer), token, vorher: aktion.endDatum };
  });
}

const DATUM_FORMAT = /^\d{4}-\d{2}-\d{2}$/;

// Liefertermin setzen oder entfernen (null). „vorher“ für Protokoll und Mail; gleich dem neuen, wenn sich nichts geändert hat.
export async function lieferterminSetzen(code: string, termin: string | null): Promise<{ aktion: Aktion; token: string; vorher: string | null }> {
  if (termin !== null && (!DATUM_FORMAT.test(termin) || Number.isNaN(Date.parse(`${termin}T12:00:00Z`)))) {
    throw new Ablehnung(400, "Bitte ein gültiges Datum angeben.");
  }
  const d = await db();
  return d.transaction(async (tx) => {
    const { aktion, token } = await aenderbareAktion(tx, code);
    const phase = aktionPhase(aktion);
    if (phase === "abgeschlossen" || phase === "storniert") throw new Ablehnung(409, "Bei abgeschlossenen oder stornierten Aktionen lässt sich der Liefertermin nicht mehr ändern.");
    if ((aktion.liefertermin ?? null) === termin) return { aktion, token, vorher: termin };
    const [row] = await tx.update(aktionen).set({ liefertermin: termin }).where(eq(aktionen.code, aktion.code)).returning();
    return { aktion: zuAktion(row, aktion.teilnehmer), token, vorher: aktion.liefertermin ?? null };
  });
}

// ---------- Lieferadresse (Paket 11) ----------

// Die Kontaktperson ändert die Adresse selbst, solange noch nicht eingekauft ist; danach nur noch das Team
// (bis zum Abschluss). Ergebnis „vorher“ für Protokoll und Hinweis; gleich der neuen, wenn sich nichts geändert hat.
export async function lieferadresseSetzen(
  code: string,
  roh: unknown,
  von: "kontaktperson" | "team",
  jetzt = Date.now(),
): Promise<{ aktion: Aktion; vorher: Lieferadresse | null }> {
  const { adresse, fehler } = lieferadressePruefen(roh);
  if (fehler) throw new Ablehnung(400, fehler);
  const d = await db();
  return d.transaction(async (tx) => {
    const { aktion } = await aenderbareAktion(tx, code);
    const s = aktionStatus(aktion, jetzt);
    if (s === "abgeschlossen" || s === "storniert") throw new Ablehnung(409, "Bei abgeschlossenen oder stornierten Aktionen lässt sich die Lieferadresse nicht mehr ändern.");
    if (von === "kontaktperson" && !["vorbereitung", "laufend", "pausiert", "bestellschluss"].includes(s)) {
      throw new Ablehnung(409, "Die Ware ist schon eingekauft. Bitte melde dich bei uns, wenn sich die Lieferadresse geändert hat.");
    }
    if (!adresse && s !== "vorbereitung" && s !== "laufend" && s !== "pausiert") {
      throw new Ablehnung(400, "Nach dem Bestellschluss brauchen wir eine Lieferadresse. Du kannst sie ändern, aber nicht löschen.");
    }
    const vorher = aktion.lieferadresse ?? null;
    if (gleicheAdresse(vorher, adresse)) return { aktion, vorher };
    const [row] = await tx.update(aktionen).set({ lieferadresse: adresse }).where(eq(aktionen.code, aktion.code)).returning();
    return { aktion: zuAktion(row, aktion.teilnehmer), vorher };
  });
}

// ---------- Start-Assistent (Paket 14) ----------

// Schritt von Hand abhaken (Zeitpunkt jetzt) oder Haken entfernen. Nur Schritte, die sich nicht nur selbst abhaken,
// und nur solange gesammelt wird. Ein schon gesetzter Haken behält seinen Zeitpunkt.
export async function startHakenSetzen(code: string, schritt: StartSchritt, erledigt: boolean, jetzt = Date.now()): Promise<Aktion> {
  if (!startSchrittAbhakbar(schritt)) throw new Ablehnung(400, "Dieser Schritt hakt sich von selbst ab.");
  const d = await db();
  return d.transaction(async (tx) => {
    const { aktion } = await aenderbareAktion(tx, code);
    if (!START_ASSISTENT_STATUS.includes(aktionStatus(aktion, jetzt))) throw new Ablehnung(409, "Der Start-Assistent ist nur bis zum Bestellschluss da.");
    const haken = aktion.startHaken ?? {};
    if (!!haken[schritt] === erledigt) return aktion;
    const { [schritt]: _, ...rest } = haken;
    const [row] = await tx
      .update(aktionen)
      .set({ startHaken: erledigt ? { ...rest, [schritt]: new Date(jetzt).toISOString() } : rest })
      .where(eq(aktionen.code, aktion.code))
      .returning();
    return zuAktion(row, aktion.teilnehmer);
  });
}

// ---------- Rechnungsempfänger (Paket 12) ----------

// Abweichender Rechnungsempfänger (null = Gruppe, Kontaktperson, Lieferadresse). Nur das Team, bis zum Abschluss.
// Wirkt nur auf künftige Rechnungen; gestellte Rechnungen bleiben, wie sie sind.
export async function rechnungsempfaengerSetzen(code: string, roh: unknown): Promise<{ aktion: Aktion; vorher: Rechnungsempfaenger | null }> {
  const { empfaenger, fehler } = rechnungsempfaengerPruefen(roh);
  if (fehler) throw new Ablehnung(400, fehler);
  const d = await db();
  return d.transaction(async (tx) => {
    const { aktion } = await aenderbareAktion(tx, code);
    if (aktionStatus(aktion) === "storniert") throw new Ablehnung(409, "Bei stornierten Aktionen gibt es keine Rechnung.");
    const vorher = aktion.rechnungsempfaenger ?? null;
    if (JSON.stringify(vorher) === JSON.stringify(empfaenger)) return { aktion, vorher };
    const [row] = await tx.update(aktionen).set({ rechnungsempfaenger: empfaenger }).where(eq(aktionen.code, aktion.code)).returning();
    return { aktion: zuAktion(row, aktion.teilnehmer), vorher };
  });
}

// Erinnerung per Mail, wenn die Lieferadresse kurz vor (oder nach) dem Bestellschluss noch fehlt – einmal je Aktion.
// Die Aktionen werden hier „reserviert“ (Zeitpunkt gesetzt), damit parallele Läufe nicht doppelt mailen.
export async function faelligeAdressErinnerungen(jetzt = Date.now()): Promise<{ aktion: Aktion; token: string }[]> {
  const d = await db();
  const grenze = new Date(jetzt + LIEFERADRESSE_ERINNERUNG_TAGE * 86_400_000);
  const kandidaten = await d
    .select()
    .from(aktionen)
    .where(
      and(
        isNull(aktionen.lieferadresse),
        isNull(aktionen.lieferadresseErinnertAm),
        isNull(aktionen.anonymisiertAm),
        inArray(aktionen.status, ["vorbereitung", "laufend"]),
        lte(aktionen.endDatum, grenze),
      ),
    );
  const ergebnis: { aktion: Aktion; token: string }[] = [];
  for (const k of kandidaten) {
    const s = aktionStatus(zuAktion(k, []), jetzt);
    if ((s !== "laufend" && s !== "bestellschluss") || !k.kontakt.email) continue;
    const [row] = await d
      .update(aktionen)
      .set({ lieferadresseErinnertAm: new Date(jetzt) })
      .where(and(eq(aktionen.code, k.code), isNull(aktionen.lieferadresseErinnertAm), isNull(aktionen.lieferadresse)))
      .returning();
    if (row) ergebnis.push({ aktion: zuAktion(row, []), token: row.verwaltungsToken });
  }
  return ergebnis;
}

export type Ansprechpartner = { name: string; telefon: string; email: string };

// Ansprechpartner im Team zuweisen (null = niemand). Nur aktive Konten mit Rolle team oder admin.
export async function ansprechpartnerSetzen(code: string, nutzerId: string | null): Promise<{ aktion: Aktion; vorher: string | null; name: string | null }> {
  const d = await db();
  return d.transaction(async (tx) => {
    const { aktion } = await aenderbareAktion(tx, code);
    let name: string | null = null;
    if (nutzerId) {
      const [n] = await tx.select().from(adminNutzer).where(eq(adminNutzer.id, nutzerId));
      if (!n || !n.aktiv || n.rolle === "nur_lesen") throw new Ablehnung(400, "Bitte ein aktives Teammitglied auswählen.");
      name = n.name;
    }
    const [row] = await tx.update(aktionen).set({ ansprechpartnerId: nutzerId }).where(eq(aktionen.code, aktion.code)).returning();
    return { aktion: zuAktion(row, aktion.teilnehmer), vorher: aktion.ansprechpartnerId ?? null, name };
  });
}

// Für Dashboard und Mails an die Kontaktperson: nur aktive Konten (deaktivierte Personen sind nicht mehr erreichbar).
export async function ladeAnsprechpartner(aktion: Pick<Aktion, "ansprechpartnerId">): Promise<Ansprechpartner | null> {
  if (!aktion.ansprechpartnerId) return null;
  const d = await db();
  const [n] = await d
    .select({ name: adminNutzer.name, telefon: adminNutzer.telefon, email: adminNutzer.email })
    .from(adminNutzer)
    .where(and(eq(adminNutzer.id, aktion.ansprechpartnerId), eq(adminNutzer.aktiv, true)));
  return n ?? null;
}

// ---------- Notizen (nur intern) ----------

const NOTIZ_MAX = 2000;

const zuNotiz = (r: typeof aktionNotizen.$inferSelect): AktionNotiz => ({ id: r.id, typ: r.typ, text: r.text, zeitpunkt: r.zeitpunkt.toISOString(), autorName: r.autorName });

export async function notizAnlegen(code: string, autor: { id: string; name: string }, typ: unknown, text: string): Promise<AktionNotiz> {
  if (!NOTIZ_TYPEN.includes(typ as NotizTyp)) throw new Ablehnung(400, "Ungültiger Notiztyp.");
  const inhalt = text.trim();
  if (!inhalt) throw new Ablehnung(400, "Bitte einen Text eingeben.");
  if (inhalt.length > NOTIZ_MAX) throw new Ablehnung(400, `Notizen dürfen höchstens ${NOTIZ_MAX} Zeichen lang sein.`);
  const d = await db();
  const [a] = await d.select({ code: aktionen.code, anonymisiertAm: aktionen.anonymisiertAm }).from(aktionen).where(eq(aktionen.code, code.toUpperCase()));
  if (!a) throw new Ablehnung(404, "Diese Aktion gibt es nicht.");
  if (a.anonymisiertAm) throw new Ablehnung(409, "Diese Aktion ist bereits anonymisiert.");
  const [row] = await d
    .insert(aktionNotizen)
    .values({ id: neueId("n"), aktionCode: a.code, typ: typ as NotizTyp, text: inhalt, autorId: autor.id, autorName: autor.name })
    .returning();
  return zuNotiz(row);
}

export async function ladeNotizen(code: string): Promise<AktionNotiz[]> {
  const d = await db();
  const rows = await d
    .select()
    .from(aktionNotizen)
    .where(eq(aktionNotizen.aktionCode, code.toUpperCase()))
    .orderBy(desc(aktionNotizen.zeitpunkt), desc(aktionNotizen.id));
  return rows.map(zuNotiz);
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

// Ergebnis (für das Protokoll): Name und neuer Zustand bzw. Name der gelöschten Kampagne, null wenn es sie nicht gibt.
export async function kampagneUmschalten(id: string): Promise<{ name: string; aktiv: boolean } | null> {
  const d = await db();
  const [row] = await d.update(kampagnen).set({ aktiv: sql`not ${kampagnen.aktiv}` }).where(eq(kampagnen.id, id)).returning({ name: kampagnen.name, aktiv: kampagnen.aktiv });
  return row ?? null;
}

export async function kampagneLoeschen(id: string): Promise<{ name: string } | null> {
  const d = await db();
  const [row] = await d.delete(kampagnen).where(eq(kampagnen.id, id)).returning({ name: kampagnen.name });
  return row ?? null;
}

// Nachricht aus dem Kontaktformular (Art „kontakt“). Andere Arten: anfrageSpeichern in src/server/anfragen.ts.
export async function kontaktSpeichern(k: { name: string; email: string; gruppe: string; nachricht: string }) {
  const d = await db();
  await d.insert(kontaktanfragen).values({ id: neueId("k"), art: "kontakt", ...k });
}
