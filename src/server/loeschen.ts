// Löschkonzept (Paket 08): personenbezogene Daten nach Ablauf der Frist anonymisieren, Auskunft und Löschung auf Anfrage.
// Mengen und Beträge bleiben immer erhalten (Statistik, Rechnung) – gelöscht werden nur Namen, E-Mail-Adressen und Telefonnummern.
// Gestellte Rechnungen (Paket 12) bleiben unverändert, auch ihr Empfänger: Für sie gilt die gesetzliche Aufbewahrungspflicht.
import { randomBytes } from "node:crypto";
import { and, asc, eq, inArray, isNotNull, isNull, lte, sql } from "drizzle-orm";
import type { Lieferadresse, Rechnungsempfaenger } from "@/data/types";
import { db, type Tx } from "./db";
import { aktionen, aktionNotizen, bestellungen, kontaktanfragen, mailLog, rechnungen, teilnehmer } from "./schema";
import { verfalleneBestellungenLoeschen } from "./repo";
import { werbendeLoeschenZurEmail, werbendeLoeschfristAnwenden, werbendeZurEmail } from "./empfehlungen";

export const LOESCHFRIST_STANDARD_TAGE = 90;

// LOESCHFRIST_TAGE aus der Umgebung; ungültige Werte fallen auf den Standard zurück (nie „sofort löschen“ aus Versehen).
export function loeschfristTage(): number {
  const n = Number(process.env.LOESCHFRIST_TAGE);
  return Number.isInteger(n) && n >= 1 ? n : LOESCHFRIST_STANDARD_TAGE;
}

export const ANONYM_BESTELLER = { name: "Anonymisiert", email: "" };
export const ANONYM_KONTAKT = { name: "Anonymisiert", email: "", telefon: "" };

const neuerToken = () => randomBytes(18).toString("base64url");

export type LoeschErgebnis = { aktionen: number; kontaktanfragen: number; verfalleneBestellungen: number; mailProtokoll: number; werbende: number };

// Ein Lauf: Aktionen, die seit mehr als LOESCHFRIST_TAGE abgeschlossen oder storniert sind, anonymisieren; Kontaktanfragen nach derselben Frist löschen.
// Mehrfaches Ausführen ist unschädlich (bereits anonymisierte Aktionen werden übersprungen).
export async function loeschfristAnwenden(jetzt = new Date()): Promise<LoeschErgebnis> {
  const d = await db();
  const grenze = new Date(jetzt.getTime() - loeschfristTage() * 86_400_000);
  const faellig = await d
    .select({ code: aktionen.code })
    .from(aktionen)
    .where(and(inArray(aktionen.status, ["abgeschlossen", "storniert"]), isNotNull(aktionen.abgeschlossenAm), lte(aktionen.abgeschlossenAm, grenze), isNull(aktionen.anonymisiertAm)));
  for (const { code } of faellig) await d.transaction((tx) => aktionAnonymisieren(tx, code, jetzt));

  // Anfragen (AD-09): Frist ab der letzten Bearbeitung; eine Wiedervorlage nach der Grenze hält die Anfrage noch fest
  const anfragen = await d
    .delete(kontaktanfragen)
    .where(
      and(
        sql`coalesce(${kontaktanfragen.bearbeitetAm}, ${kontaktanfragen.datum}) <= ${grenze}`,
        sql`(${kontaktanfragen.wiedervorlage} is null or ${kontaktanfragen.wiedervorlage} <= ${grenze.toISOString().slice(0, 10)})`,
      ),
    )
    .returning({ id: kontaktanfragen.id });
  const verfallen = await verfalleneBestellungenLoeschen();
  // Mail-Protokoll (Paket 16): nach derselben Frist
  const mails = await d.delete(mailLog).where(lte(mailLog.zeitpunkt, grenze)).returning({ id: mailLog.id });
  // Empfehlungsprogramm: Werbende ohne offene Prämie und ohne laufende Aktion nach derselben Frist
  const werbendeAnzahl = await werbendeLoeschfristAnwenden(grenze, jetzt);
  return { aktionen: faellig.length, kontaktanfragen: anfragen.length, verfalleneBestellungen: verfallen, mailProtokoll: mails.length, werbende: werbendeAnzahl };
}

// Kontaktdaten und Lieferadresse leeren, Bestellende anonymisieren, Teilnehmende in „Teilnehmer 1…n“ umbenennen (Reihenfolge der Anmeldung).
// Unbestätigte Bestellungen zählen nie und werden gelöscht. Alle Links (Verwaltung, Bestellung) werden ungültig.
async function aktionAnonymisieren(tx: Tx, code: string, jetzt: Date) {
  const [row] = await tx.select({ anonymisiertAm: aktionen.anonymisiertAm }).from(aktionen).where(eq(aktionen.code, code)).for("update");
  if (!row || row.anonymisiertAm) return;

  await tx.delete(bestellungen).where(and(eq(bestellungen.aktionCode, code), eq(bestellungen.status, "unbestaetigt")));
  const best = await tx.select({ id: bestellungen.id }).from(bestellungen).where(eq(bestellungen.aktionCode, code));
  for (const b of best) {
    await tx.update(bestellungen).set({ besteller: ANONYM_BESTELLER, zugriffsToken: neuerToken() }).where(eq(bestellungen.id, b.id));
  }

  const tn = await tx.select({ id: teilnehmer.id }).from(teilnehmer).where(eq(teilnehmer.aktionCode, code)).orderBy(asc(teilnehmer.erstellt), asc(teilnehmer.id));
  // Zweistufig, damit der eindeutige Name je Aktion nie kurzzeitig doppelt vorkommt (z. B. eine echte „Teilnehmer 2“)
  for (const t of tn) await tx.update(teilnehmer).set({ name: `~${t.id}`, schluessel: neuerToken() }).where(eq(teilnehmer.id, t.id));
  for (const [i, t] of tn.entries()) await tx.update(teilnehmer).set({ name: `Teilnehmer ${i + 1}` }).where(eq(teilnehmer.id, t.id));

  // Notizen des Teams (Paket 10) enthalten Absprachen mit der Kontaktperson – mit der Aktion löschen
  await tx.delete(aktionNotizen).where(eq(aktionNotizen.aktionCode, code));
  await tx.update(aktionen).set({ kontakt: ANONYM_KONTAKT, lieferadresse: null, rechnungsempfaenger: null, verwaltungsToken: neuerToken(), passwortHash: null, anonymisiertAm: jetzt }).where(eq(aktionen.code, code));
}

// ---------- Auskunft und Löschung auf Anfrage (Admin) ----------

export type Auskunft = {
  email: string;
  erstellt: string;
  aktionenAlsKontaktperson: {
    code: string;
    gruppenname: string;
    projekt: string;
    status: string;
    erstellt: string;
    kontakt: { name: string; email: string; telefon: string };
    lieferadresse: Lieferadresse | null; // Paket 11
    rechnungsempfaenger: Rechnungsempfaenger | null; // Paket 12
    rechnungen: string[]; // Nummern gestellter Rechnungen – bleiben wegen der Aufbewahrungspflicht auch nach dem Löschen erhalten
  }[];
  bestellungen: {
    id: string;
    aktionCode: string;
    gruppenname: string;
    besteller: { name: string; email: string };
    positionen: { produktId: string; menge: number }[];
    status: string;
    datum: string;
    bestaetigtAm: string | null;
  }[];
  kontaktanfragen: { id: string; art: string; name: string; email: string; gruppe: string; nachricht: string; daten: Record<string, unknown>; datum: string; status: string; notiz: string }[];
  notizen: { aktionCode: string; typ: string; text: string; zeitpunkt: string }[]; // Notizen des Teams zu Aktionen der Kontaktperson (Paket 10)
  // Empfehlungsprogramm: Anmeldung als werbende Person und Prämien (Beträge bleiben nach dem Löschen erhalten)
  werbende: { code: string; name: string; email: string; erstellt: string; praemien: { aktionCode: string; betrag: number; status: string; ausgezahltAm: string | null }[] }[];
  laufendeAktionen: string[]; // Codes noch nicht abgeschlossener (und nicht stornierter) Aktionen, in denen die Person Kontaktperson ist
};

const normal = (email: string) => email.trim().toLowerCase();

// Sucht in allen Tabellen mit E-Mail-Adressen (Aktion: Kontaktperson, Bestellung: Bestellende, Kontaktformular).
// Teilnehmende haben keine E-Mail-Adresse und lassen sich darüber nicht finden.
export async function auskunft(email: string): Promise<Auskunft> {
  const e = normal(email);
  const d = await db();
  const [akt, best, anfragen, werb] = await Promise.all([
    d.select().from(aktionen).where(sql`lower(${aktionen.kontakt}->>'email') = ${e}`).orderBy(asc(aktionen.erstellt)),
    d
      .select({ b: bestellungen, gruppenname: aktionen.gruppenname })
      .from(bestellungen)
      .innerJoin(aktionen, eq(aktionen.code, bestellungen.aktionCode))
      .where(sql`lower(${bestellungen.besteller}->>'email') = ${e}`)
      .orderBy(asc(bestellungen.datum)),
    d.select().from(kontaktanfragen).where(sql`lower(${kontaktanfragen.email}) = ${e}`).orderBy(asc(kontaktanfragen.datum)),
    werbendeZurEmail(d, e),
  ]);
  const codes = akt.map((a) => a.code);
  const [notizen, rech] = codes.length
    ? await Promise.all([
        d.select().from(aktionNotizen).where(inArray(aktionNotizen.aktionCode, codes)).orderBy(asc(aktionNotizen.zeitpunkt)),
        d.select({ aktionCode: rechnungen.aktionCode, nummer: rechnungen.nummer }).from(rechnungen).where(and(inArray(rechnungen.aktionCode, codes), isNotNull(rechnungen.nummer))).orderBy(asc(rechnungen.nummer)),
      ])
    : [[], []];
  return {
    email: e,
    erstellt: new Date().toISOString(),
    aktionenAlsKontaktperson: akt.map((a) => ({ code: a.code, gruppenname: a.gruppenname, projekt: a.projekt, status: a.status, erstellt: a.erstellt.toISOString(), kontakt: a.kontakt, lieferadresse: a.lieferadresse ?? null, rechnungsempfaenger: a.rechnungsempfaenger ?? null, rechnungen: rech.filter((r) => r.aktionCode === a.code).map((r) => r.nummer!) })),
    bestellungen: best.map(({ b, gruppenname }) => ({
      id: b.id,
      aktionCode: b.aktionCode,
      gruppenname,
      besteller: b.besteller,
      positionen: b.positionen,
      status: b.status,
      datum: b.datum.toISOString(),
      bestaetigtAm: b.bestaetigtAm?.toISOString() ?? null,
    })),
    kontaktanfragen: anfragen.map((k) => ({ id: k.id, art: k.art, name: k.name, email: k.email, gruppe: k.gruppe, nachricht: k.nachricht, daten: k.daten, datum: k.datum.toISOString(), status: k.status, notiz: k.notiz })),
    notizen: notizen.map((n) => ({ aktionCode: n.aktionCode, typ: n.typ, text: n.text, zeitpunkt: n.zeitpunkt.toISOString() })),
    werbende: werb.map((w) => ({
      code: w.code,
      name: w.name,
      email: w.email,
      erstellt: w.erstellt,
      praemien: w.praemien.map((p) => ({ aktionCode: p.aktionCode, betrag: p.betrag, status: p.status, ausgezahltAm: p.ausgezahltAm })),
    })),
    laufendeAktionen: akt.filter((a) => a.status !== "abgeschlossen" && a.status !== "storniert").map((a) => a.code),
  };
}

export type AuskunftLoeschErgebnis = { aktionen: number; bestellungen: number; kontaktanfragen: number; werbende: number };

// Löschen auf Anfrage: Kontaktanfragen und unbestätigte Bestellungen löschen, sonst anonymisieren (Beträge bleiben).
// Betrifft nur die Daten zu dieser E-Mail-Adresse – andere Bestellende und Teilnehmende derselben Aktion bleiben unverändert.
export async function auskunftLoeschen(email: string): Promise<AuskunftLoeschErgebnis> {
  const e = normal(email);
  const d = await db();
  return d.transaction(async (tx) => {
    const kontaktTreffer = sql`lower(${aktionen.kontakt}->>'email') = ${e}`;
    const akt = await tx.update(aktionen).set({ kontakt: ANONYM_KONTAKT, lieferadresse: null, rechnungsempfaenger: null }).where(kontaktTreffer).returning({ code: aktionen.code });
    if (akt.length) await tx.delete(aktionNotizen).where(inArray(aktionNotizen.aktionCode, akt.map((a) => a.code)));
    const bestellerTreffer = sql`lower(${bestellungen.besteller}->>'email') = ${e}`;
    const unbestaetigt = await tx.delete(bestellungen).where(and(bestellerTreffer, eq(bestellungen.status, "unbestaetigt"))).returning({ id: bestellungen.id });
    const ids = (await tx.select({ id: bestellungen.id }).from(bestellungen).where(bestellerTreffer)).map((b) => b.id);
    for (const id of ids) await tx.update(bestellungen).set({ besteller: ANONYM_BESTELLER, zugriffsToken: neuerToken() }).where(eq(bestellungen.id, id));
    const anfragen = await tx.delete(kontaktanfragen).where(sql`lower(${kontaktanfragen.email}) = ${e}`).returning({ id: kontaktanfragen.id });
    const werb = await werbendeLoeschenZurEmail(tx, e);
    return { aktionen: akt.length, bestellungen: unbestaetigt.length + ids.length, kontaktanfragen: anfragen.length, werbende: werb };
  });
}

