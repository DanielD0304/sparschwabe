// Rechnung, Abrechnung und Zahlungseingang (Paket 12). Bezahlt wird immer außerhalb der Website (bar oder Überweisung);
// hier wird nur berechnet, dokumentiert und vermerkt. Alle Beträge kommen aus rechnungFuerAktion (src/lib/berechnungen.ts).
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import type { Abrechnung, RechnungInhalt, RechnungKurz } from "@/data/rechnung";
import { type Aktion, type Bestellung, type Kampagne, type Zahlung, ZAHLUNGS_ARTEN, type ZahlungsArt } from "@/data/types";
import {
  aktionStatus,
  berlinTag,
  cent,
  faelligkeit,
  rechnungFuerAktion,
  type RechnungsBerechnung,
  zahlungsStand,
} from "@/lib/berechnungen";
import { type RechnungsKonfig, rechnungsKonfig } from "@/lib/brand";
import { rechnungsempfaengerFuer } from "@/lib/rechnungsempfaenger";
import { neueId } from "@/lib/utils";
import { db, type Tx } from "./db";
import { Ablehnung, aenderbareAktion, ladeBestellungen, ladeKampagnen } from "./repo";
import { rechnungen, rechnungsZaehler, zahlungen } from "./schema";

type RechnungRow = typeof rechnungen.$inferSelect;
type ZahlungRow = typeof zahlungen.$inferSelect;

export type RechnungVoll = RechnungKurz & { inhalt: RechnungInhalt };

const zuRechnung = (r: RechnungRow): RechnungVoll => ({
  id: r.id,
  art: r.art,
  status: r.status,
  nummer: r.nummer,
  datum: r.datum,
  leistungsdatum: r.leistungsdatum,
  faelligAm: r.faelligAm,
  betrag: Number(r.betrag),
  versendetAm: r.versendetAm?.toISOString() ?? null,
  stornoVonNummer: r.inhalt.storno?.nummer ?? null,
  erstellt: r.erstellt.toISOString(),
  inhalt: r.inhalt,
});

export const kurz = ({ inhalt: _, ...r }: RechnungVoll): RechnungKurz => r;

const zuZahlung = (r: ZahlungRow): Zahlung => ({
  id: r.id,
  betrag: Number(r.betrag),
  datum: r.datum,
  art: r.art,
  notiz: r.notiz,
  erfasstVon: r.erfasstVonName,
  erstellt: r.erstellt.toISOString(),
});

// ---------- Nummern ----------

// {JAHR} = Jahr des Rechnungsdatums, {NR} = laufende Nummer im Nummernkreis, mindestens vierstellig.
export const rechnungsnummer = (format: string, datum: string, nr: number) => format.replaceAll("{JAHR}", datum.slice(0, 4)).replaceAll("{NR}", String(nr).padStart(4, "0"));

// Mit {JAHR} im Format beginnt jedes Jahr ein neuer Nummernkreis, sonst läuft die Nummer durch.
export const nummernkreis = (format: string, datum: string) => (format.includes("{JAHR}") ? datum.slice(0, 4) : "alle");

// Nächste Nummer – nur innerhalb der Transaktion aufrufen, die die Rechnung stellt. Bricht sie ab, wird auch der Zähler
// zurückgesetzt: keine Lücken. Gleichzeitige Aufrufe warten auf die Zeilensperre des Zählers.
async function naechsteNummer(tx: Tx, datum: string, konfig: RechnungsKonfig): Promise<string> {
  const [z] = await tx
    .insert(rechnungsZaehler)
    .values({ kreis: nummernkreis(konfig.nummernFormat, datum), letzte: 1 })
    .onConflictDoUpdate({ target: rechnungsZaehler.kreis, set: { letzte: sql`${rechnungsZaehler.letzte} + 1` } })
    .returning({ letzte: rechnungsZaehler.letzte });
  return rechnungsnummer(konfig.nummernFormat, datum, z.letzte);
}

// ---------- Abrechnung (Dashboard, interner Bereich) ----------

// Vor der Rechnung live berechnet („vorläufig“), danach genau die Werte der gestellten Rechnung.
export function abrechnungBerechnen(
  aktion: Aktion,
  bestellungen: Bestellung[],
  kampagnen: Kampagne[],
  rechnungenDerAktion: RechnungVoll[],
  zahlungenDerAktion: Pick<Zahlung, "betrag">[],
  konfig: RechnungsKonfig = rechnungsKonfig(),
  jetzt = Date.now(),
): Abrechnung {
  const gueltig = rechnungenDerAktion.find((r) => r.art === "rechnung" && r.status === "gestellt") ?? null;
  const berechnung = gueltig ? gueltig.inhalt.berechnung : rechnungFuerAktion(aktion, bestellungen, kampagnen, { kleinunternehmer: konfig.kleinunternehmer });
  const betrag = gueltig ? gueltig.betrag : berechnung.rechnungsbetrag;
  const faelligAm = gueltig?.faelligAm ?? null;
  return {
    vorlaeufig: !gueltig,
    berechnung,
    rechnung: gueltig ? kurz(gueltig) : null,
    stand: zahlungsStand(aktion, betrag, zahlungenDerAktion, faelligAm, jetzt),
    faelligAm,
    zahlungszielTage: gueltig?.inhalt.zahlungszielTage ?? konfig.zahlungszielTage,
    bank: gueltig?.inhalt.bank ?? konfig.bank,
    verwendungszweck: gueltig?.nummer ?? `Aktion ${aktion.code}`,
  };
}

export async function ladeRechnungen(code: string, tx?: Tx): Promise<RechnungVoll[]> {
  const d = tx ?? (await db());
  const rows = await d.select().from(rechnungen).where(eq(rechnungen.aktionCode, code.toUpperCase())).orderBy(desc(rechnungen.erstellt), desc(rechnungen.id));
  return rows.map(zuRechnung);
}

export async function ladeZahlungen(code: string): Promise<Zahlung[]> {
  const d = await db();
  const rows = await d.select().from(zahlungen).where(eq(zahlungen.aktionCode, code.toUpperCase())).orderBy(asc(zahlungen.datum), asc(zahlungen.erstellt));
  return rows.map(zuZahlung);
}

export async function ladeAbrechnung(aktion: Aktion, bestellungen: Bestellung[], kampagnen: Kampagne[]): Promise<Abrechnung> {
  const [r, z] = await Promise.all([ladeRechnungen(aktion.code), ladeZahlungen(aktion.code)]);
  return abrechnungBerechnen(aktion, bestellungen, kampagnen, r, z);
}

// Für die Übersicht im internen Bereich: Abrechnung aller Aktionen auf einmal (gleiche Berechnung wie oben).
export async function ladeAbrechnungen(aktionen: Aktion[], bestellungen: Bestellung[], kampagnen: Kampagne[]): Promise<Record<string, Abrechnung>> {
  const d = await db();
  const [r, z] = await Promise.all([
    d.select().from(rechnungen).where(and(eq(rechnungen.art, "rechnung"), eq(rechnungen.status, "gestellt"))),
    d.select().from(zahlungen),
  ]);
  const konfig = rechnungsKonfig();
  const jetzt = Date.now();
  return Object.fromEntries(
    aktionen.map((a) => [
      a.code,
      abrechnungBerechnen(
        a,
        bestellungen.filter((b) => b.aktionCode === a.code),
        kampagnen,
        r.filter((x) => x.aktionCode === a.code).map(zuRechnung),
        z.filter((x) => x.aktionCode === a.code).map(zuZahlung),
        konfig,
        jetzt,
      ),
    ]),
  );
}

// ---------- Rechnung erstellen, stellen, stornieren ----------

const RECHNUNG_AB = ["geliefert", "bezahlt", "abgeschlossen"];

// Vergleich unabhängig von der Reihenfolge der Schlüssel (jsonb sortiert sie beim Speichern um).
function gleich(a: unknown, b: unknown): boolean {
  const ordnen = (v: unknown): unknown =>
    Array.isArray(v) ? v.map(ordnen) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).sort(([x], [y]) => x.localeCompare(y)).map(([k, w]) => [k, ordnen(w)])) : v;
  return JSON.stringify(ordnen(a)) === JSON.stringify(ordnen(b));
}

// Lädt Aktion (gesperrt), Bestellungen und Kampagnen und berechnet den Inhalt einer neuen Rechnung.
async function neuerInhalt(tx: Tx, code: string, jetzt: number) {
  const { aktion } = await aenderbareAktion(tx, code);
  if (!RECHNUNG_AB.includes(aktionStatus(aktion, jetzt))) throw new Ablehnung(409, "Eine Rechnung lässt sich erst erstellen, wenn die Aktion geliefert ist.");
  if (!aktion.liefertermin) throw new Ablehnung(409, "Bitte zuerst den Liefertermin eintragen – er ist das Leistungsdatum der Rechnung.");
  const empfaenger = rechnungsempfaengerFuer(aktion);
  if (!empfaenger) throw new Ablehnung(409, "Es fehlt eine Rechnungsanschrift. Bitte Rechnungsempfänger oder Lieferadresse eintragen.");
  const [bestellungen, kampagnen] = await Promise.all([ladeBestellungen(aktion.code, tx), ladeKampagnen(tx)]);
  const konfig = rechnungsKonfig();
  const inhalt: RechnungInhalt = {
    berechnung: rechnungFuerAktion(aktion, bestellungen, kampagnen, { kleinunternehmer: konfig.kleinunternehmer }),
    empfaenger,
    absender: konfig.absender,
    steuernummer: konfig.steuernummer,
    ustId: konfig.ustId,
    bank: konfig.bank,
    zahlungszielTage: konfig.zahlungszielTage,
    aktion: { code: aktion.code, gruppenname: aktion.gruppenname, projekt: aktion.projekt },
    storno: null,
  };
  return { aktion, inhalt, leistungsdatum: aktion.liefertermin, konfig };
}

async function offeneRechnung(tx: Tx, code: string) {
  const [row] = await tx
    .select()
    .from(rechnungen)
    .where(and(eq(rechnungen.aktionCode, code), eq(rechnungen.art, "rechnung"), inArray(rechnungen.status, ["entwurf", "gestellt"])))
    .for("update");
  return row ?? null;
}

// Entwurf erstellen oder mit dem aktuellen Stand neu berechnen. Ein Entwurf hat noch keine Nummer und kein Datum.
export async function rechnungEntwurf(code: string, jetzt = Date.now()): Promise<{ rechnung: RechnungVoll; neu: boolean }> {
  const d = await db();
  return d.transaction(async (tx) => {
    const { aktion, inhalt, leistungsdatum } = await neuerInhalt(tx, code, jetzt);
    const offen = await offeneRechnung(tx, aktion.code);
    if (offen?.status === "gestellt") throw new Ablehnung(409, "Für diese Aktion gibt es schon eine gestellte Rechnung. Zum Korrigieren erst stornieren.");
    const werte = { inhalt, leistungsdatum, betrag: inhalt.berechnung.rechnungsbetrag };
    const [row] = offen
      ? await tx.update(rechnungen).set(werte).where(eq(rechnungen.id, offen.id)).returning()
      : await tx.insert(rechnungen).values({ id: neueId("r"), aktionCode: aktion.code, art: "rechnung", status: "entwurf", ...werte }).returning();
    return { rechnung: zuRechnung(row), neu: !offen };
  });
}

// Entwurf stellen: Nummer und Datum vergeben, Inhalt einfrieren. Hat sich seit dem Entwurf etwas geändert, lehnen wir ab –
// gestellt wird nur, was das Team im Entwurf geprüft hat.
export async function rechnungStellen(code: string, id: string, jetzt = Date.now()): Promise<RechnungVoll> {
  const d = await db();
  return d.transaction(async (tx) => {
    const { aktion, inhalt, leistungsdatum, konfig } = await neuerInhalt(tx, code, jetzt);
    const offen = await offeneRechnung(tx, aktion.code);
    if (!offen || offen.id !== id || offen.status !== "entwurf") throw new Ablehnung(409, "Diesen Entwurf gibt es nicht (mehr). Bitte die Seite neu laden.");
    if (!gleich(offen.inhalt.berechnung, inhalt.berechnung) || !gleich(offen.inhalt.empfaenger, inhalt.empfaenger) || offen.leistungsdatum !== leistungsdatum) {
      throw new Ablehnung(409, "Seit dem Entwurf hat sich etwas geändert (Bestellungen, Boni, Empfänger oder Liefertermin). Bitte den Entwurf neu berechnen und prüfen.");
    }
    const datum = berlinTag(jetzt);
    const nummer = await naechsteNummer(tx, datum, konfig);
    const [row] = await tx
      .update(rechnungen)
      .set({ status: "gestellt", nummer, datum, faelligAm: faelligkeit(datum, konfig.zahlungszielTage), inhalt, betrag: inhalt.berechnung.rechnungsbetrag })
      .where(eq(rechnungen.id, id))
      .returning();
    return zuRechnung(row);
  });
}

// Alle Beträge mit umgekehrtem Vorzeichen (Stornorechnung).
function negiert(b: RechnungsBerechnung): RechnungsBerechnung {
  const minus = (n: number) => cent(-n);
  return {
    ...b,
    positionen: b.positionen.map((p) => ({ ...p, menge: -p.menge, betrag: minus(p.betrag) })),
    steuern: b.steuern.map((s) => ({ ...s, brutto: minus(s.brutto), netto: minus(s.netto), steuer: minus(s.steuer) })),
    summeBrutto: minus(b.summeBrutto),
    summeNetto: minus(b.summeNetto),
    summeSteuer: minus(b.summeSteuer),
    gutschriften: b.gutschriften.map((g) => ({ ...g, betrag: minus(g.betrag) })),
    rechnungsbetrag: minus(b.rechnungsbetrag),
  };
}

// Gestellte Rechnung stornieren: Original bleibt unverändert (nur Status „storniert“), dazu eine Stornorechnung mit eigener
// Nummer und negativen Beträgen. Danach kann ein neuer Entwurf erstellt werden.
export async function rechnungStornieren(code: string, id: string, jetzt = Date.now()): Promise<{ original: RechnungVoll; storno: RechnungVoll }> {
  const d = await db();
  return d.transaction(async (tx) => {
    const { aktion } = await aenderbareAktion(tx, code);
    const [row] = await tx.select().from(rechnungen).where(and(eq(rechnungen.id, id), eq(rechnungen.aktionCode, aktion.code))).for("update");
    if (!row) throw new Ablehnung(404, "Diese Rechnung gibt es nicht.");
    if (row.art !== "rechnung" || row.status !== "gestellt") throw new Ablehnung(409, "Stornieren lassen sich nur gestellte Rechnungen.");
    const datum = berlinTag(jetzt);
    const nummer = await naechsteNummer(tx, datum, rechnungsKonfig());
    const [original] = await tx.update(rechnungen).set({ status: "storniert" }).where(eq(rechnungen.id, row.id)).returning();
    const [storno] = await tx
      .insert(rechnungen)
      .values({
        id: neueId("r"),
        aktionCode: aktion.code,
        art: "storno",
        status: "gestellt",
        nummer,
        datum,
        leistungsdatum: row.leistungsdatum,
        betrag: cent(-Number(row.betrag)),
        inhalt: { ...row.inhalt, berechnung: negiert(row.inhalt.berechnung), storno: { nummer: row.nummer!, datum: row.datum! } },
        stornoVonId: row.id,
      })
      .returning();
    return { original: zuRechnung(original), storno: zuRechnung(storno) };
  });
}

export async function entwurfVerwerfen(code: string, id: string): Promise<boolean> {
  const d = await db();
  const geloescht = await d
    .delete(rechnungen)
    .where(and(eq(rechnungen.id, id), eq(rechnungen.aktionCode, code.toUpperCase()), eq(rechnungen.status, "entwurf")))
    .returning({ id: rechnungen.id });
  return geloescht.length > 0;
}

export async function ladeRechnung(code: string, id: string): Promise<RechnungVoll | null> {
  const d = await db();
  const [row] = await d.select().from(rechnungen).where(and(eq(rechnungen.id, id), eq(rechnungen.aktionCode, code.toUpperCase())));
  return row ? zuRechnung(row) : null;
}

export async function alsVersendetMarkieren(id: string) {
  const d = await db();
  await d.update(rechnungen).set({ versendetAm: new Date() }).where(eq(rechnungen.id, id));
}

// ---------- Zahlungseingang ----------

const DATUM_FORMAT = /^\d{4}-\d{2}-\d{2}$/;
const BETRAG_MAX = 1_000_000;

export async function zahlungVermerken(
  code: string,
  roh: { betrag: unknown; datum: unknown; art: unknown; notiz: unknown },
  nutzer: { id: string; name: string },
  jetzt = Date.now(),
): Promise<Zahlung> {
  const betrag = cent(Number(typeof roh.betrag === "string" ? roh.betrag.replace(",", ".") : roh.betrag));
  if (!(betrag > 0) || betrag > BETRAG_MAX) throw new Ablehnung(400, "Bitte einen Betrag über 0 € angeben.");
  const datum = typeof roh.datum === "string" ? roh.datum : "";
  if (!DATUM_FORMAT.test(datum) || Number.isNaN(Date.parse(`${datum}T12:00:00Z`))) throw new Ablehnung(400, "Bitte ein gültiges Zahlungsdatum angeben.");
  if (datum > berlinTag(jetzt)) throw new Ablehnung(400, "Das Zahlungsdatum kann nicht in der Zukunft liegen.");
  if (!ZAHLUNGS_ARTEN.includes(roh.art as ZahlungsArt)) throw new Ablehnung(400, "Bitte die Zahlungsart wählen (bar oder Überweisung).");
  const notiz = typeof roh.notiz === "string" ? roh.notiz.trim().slice(0, 500) : "";
  const d = await db();
  return d.transaction(async (tx) => {
    const { aktion } = await aenderbareAktion(tx, code);
    if (aktionStatus(aktion, jetzt) === "storniert") throw new Ablehnung(409, "Bei stornierten Aktionen gibt es nichts zu bezahlen.");
    const [row] = await tx
      .insert(zahlungen)
      .values({ id: neueId("z"), aktionCode: aktion.code, betrag, datum, art: roh.art as ZahlungsArt, notiz, erfasstVonId: nutzer.id, erfasstVonName: nutzer.name })
      .returning();
    return zuZahlung(row);
  });
}

// Versehentlich erfasste Zahlung entfernen (steht mit Betrag im Protokoll). null = gab es nicht.
export async function zahlungLoeschen(code: string, id: string): Promise<Zahlung | null> {
  const d = await db();
  return d.transaction(async (tx) => {
    const { aktion } = await aenderbareAktion(tx, code);
    const [row] = await tx.delete(zahlungen).where(and(eq(zahlungen.id, id), eq(zahlungen.aktionCode, aktion.code))).returning();
    return row ? zuZahlung(row) : null;
  });
}
