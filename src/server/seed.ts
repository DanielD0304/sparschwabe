// Startdaten: Der Kampagnenweg aus dem Finanzplan wird immer angelegt, wenn noch keine Kampagne existiert.
// Demo-Aktionen und -Bestellungen nur mit DEMO_DATEN=true (lokal/Präsentation – im echten Betrieb aus lassen).
import { count } from "drizzle-orm";
import { erzeugeDemoDaten, erzeugeDemoKampagnen } from "@/data/demo";
import type { DB, DbOderTx } from "./db";
import { aktionen, bestellungen, kampagnen, kontaktanfragen, teilnehmer } from "./schema";

export const demoAktiv = () => process.env.DEMO_DATEN === "true";

// Verwaltungslinks der Demo-Aktionen sind absichtlich vorhersehbar (Startseite verlinkt sie).
export const demoToken = (code: string) => `demo-${code.toLowerCase()}`;

export async function seedFallsLeer(d: DB) {
  const [{ n: anzahlKampagnen }] = await d.select({ n: count() }).from(kampagnen);
  if (anzahlKampagnen === 0) await kampagnenAnlegen(d);

  if (!demoAktiv()) return;
  const [{ n: anzahlAktionen }] = await d.select({ n: count() }).from(aktionen);
  if (anzahlAktionen === 0) await d.transaction((tx) => demoAnlegen(tx));
}

async function kampagnenAnlegen(d: DbOderTx) {
  const rows = erzeugeDemoKampagnen().map((k) => ({ ...k, start: new Date(k.start), ende: new Date(k.ende) }));
  await d.insert(kampagnen).values(rows).onConflictDoNothing();
}

async function demoAnlegen(d: DbOderTx) {
  const demo = erzeugeDemoDaten();
  // Mehrere Server-Instanzen könnten gleichzeitig seeden – onConflictDoNothing macht das unschädlich.
  await d
    .insert(aktionen)
    .values(
      demo.aktionen.map((a) => ({
        code: a.code,
        verwaltungsToken: demoToken(a.code),
        gruppenname: a.gruppenname,
        typ: a.typ,
        plz: a.plz,
        projekt: a.projekt,
        zielbetrag: a.zielbetrag,
        teilnehmerGeplant: a.teilnehmer.length,
        status: a.status,
        startDatum: new Date(a.startDatum),
        endDatum: new Date(a.endDatum),
        kontakt: a.kontakt,
        wegWahl: a.wegWahl ?? {},
      })),
    )
    .onConflictDoNothing();
  await d
    .insert(teilnehmer)
    .values(demo.aktionen.flatMap((a) => a.teilnehmer.map((t) => ({ id: t.id, aktionCode: a.code, name: t.name, schluessel: t.schluessel }))))
    .onConflictDoNothing();
  await d
    .insert(bestellungen)
    .values(
      demo.bestellungen.map((b) => ({
        ...b,
        datum: new Date(b.datum),
        bestaetigtAm: b.bestaetigtAm ? new Date(b.bestaetigtAm) : null,
        zugriffsToken: `demo-${b.id.toLowerCase()}`,
      })),
    )
    .onConflictDoNothing();
}

// Nur im Demo-Modus: alles löschen und neu anlegen – in einer Transaktion, damit nie ein halber Zustand sichtbar ist.
export async function demoZuruecksetzen(d: DB) {
  if (!demoAktiv()) throw new Error("Zurücksetzen ist nur im Demo-Modus erlaubt.");
  await d.transaction(async (tx) => {
    await tx.delete(bestellungen);
    await tx.delete(teilnehmer);
    await tx.delete(aktionen);
    await tx.delete(kontaktanfragen);
    await tx.delete(kampagnen);
    await kampagnenAnlegen(tx);
    await demoAnlegen(tx);
  });
}
