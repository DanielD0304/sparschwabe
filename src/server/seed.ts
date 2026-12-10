// Startdaten: Der Kampagnenweg aus dem Finanzplan wird immer angelegt, wenn noch keine Kampagne existiert.
// Demo-Aktionen und -Bestellungen nur mit DEMO_DATEN=true (lokal/Präsentation – im echten Betrieb aus lassen).
import { randomBytes } from "node:crypto";
import { count, eq, like, sql } from "drizzle-orm";
import { erzeugeDemoDaten, erzeugeDemoKampagnen } from "@/data/demo";
import type { DB, DbOderTx } from "./db";
import { mitPreisen, preiseEingefroren } from "@/lib/berechnungen";
import { neueId } from "@/lib/utils";
import { adminNutzer, aktionen, bestellungen, kampagnen, kontaktanfragen, praemien, rechnungen, rechnungsZaehler, teilnehmer, werbende, zahlungen } from "./schema";

export const demoAktiv = () => process.env.DEMO_DATEN === "true";

// Verwaltungslinks der Demo-Aktionen sind absichtlich vorhersehbar (Startseite verlinkt sie).
export const demoToken = (code: string) => `demo-${code.toLowerCase()}`;

export async function seedFallsLeer(d: DB) {
  await ersterAdminFallsLeer(d);
  const [{ n: anzahlKampagnen }] = await d.select({ n: count() }).from(kampagnen);
  if (anzahlKampagnen === 0) await kampagnenAnlegen(d);

  if (!demoAktiv()) {
    await demoTokensErsetzen(d);
  } else {
    const [{ n: anzahlAktionen }] = await d.select({ n: count() }).from(aktionen);
    if (anzahlAktionen === 0) await d.transaction((tx) => demoAnlegen(tx));
  }
  await preiseEinfrieren(d);
}

// Einmaliger Backfill (#37): Positionen ohne Preis-Snapshot bekommen die heutigen Katalogwerte. Läuft bei jedem Start,
// ändert aber nur Bestellungen, bei denen noch eine Position ohne Snapshot ist – ein zweiter Lauf ändert nichts.
// Steht hier statt in scripts/migrate.mjs, weil die Produktdaten TypeScript sind. Das Änderungsprotokoll bleibt, wie es
// ist; alte Einträge ohne Snapshot liest positionsPreis() mit dem Katalogwert. Rückgabe: Zahl der geänderten Bestellungen.
export async function preiseEinfrieren(d: DbOderTx): Promise<number> {
  const offen = await d
    .select({ id: bestellungen.id, positionen: bestellungen.positionen })
    .from(bestellungen)
    .where(sql`jsonb_path_exists(${bestellungen.positionen}, '$[*] ? (!(exists(@.vk) && exists(@.gruppenanteil) && exists(@.mwstSatz)))')`);
  let geaendert = 0;
  for (const { id, positionen } of offen) {
    const neu = positionen.map((p) => (preiseEingefroren([p]) ? p : mitPreisen([p])[0]));
    if (!preiseEingefroren(neu)) continue; // unbekanntes Produkt: nichts zu holen, bleibt wie es ist
    await d.update(bestellungen).set({ positionen: neu }).where(eq(bestellungen.id, id));
    geaendert++;
  }
  return geaendert;
}

// Betriebsmodus: Stammen Aktionen oder Bestellungen noch aus einem früheren Demo-Lauf, bekommen sie zufällige Schlüssel –
// die vorhersehbaren Demo-Links funktionieren dann nicht mehr.
async function demoTokensErsetzen(d: DbOderTx) {
  const zufall = () => randomBytes(18).toString("base64url");
  const alteAktionen = await d.select({ code: aktionen.code }).from(aktionen).where(like(aktionen.verwaltungsToken, "demo-%"));
  for (const { code } of alteAktionen) {
    await d.update(aktionen).set({ verwaltungsToken: zufall() }).where(eq(aktionen.code, code));
    // Schlüssel der persönlichen Links stammen aus einem festen Zufallsstartwert (src/data/demo.ts)
    const tn = await d.select({ id: teilnehmer.id }).from(teilnehmer).where(eq(teilnehmer.aktionCode, code));
    for (const { id } of tn) await d.update(teilnehmer).set({ schluessel: zufall() }).where(eq(teilnehmer.id, id));
  }
  const alteBestellungen = await d.select({ id: bestellungen.id }).from(bestellungen).where(like(bestellungen.zugriffsToken, "demo-%"));
  for (const { id } of alteBestellungen) await d.update(bestellungen).set({ zugriffsToken: zufall() }).where(eq(bestellungen.id, id));
}

// Paket 09: Gibt es noch kein Konto für den internen Bereich, legt ADMIN_ERSTE_EMAIL beim Start einen Admin an.
// Der Name ist zunächst der Teil vor dem @ und lässt sich auf der Seite „Team“ ändern.
async function ersterAdminFallsLeer(d: DbOderTx) {
  const email = (process.env.ADMIN_ERSTE_EMAIL ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return;
  const [{ n }] = await d.select({ n: count() }).from(adminNutzer);
  if (n > 0) return;
  // Mehrere Server-Instanzen könnten gleichzeitig starten – der eindeutige Index auf der Adresse macht das unschädlich.
  await d.insert(adminNutzer).values({ id: neueId("an"), name: email.split("@")[0], email, rolle: "admin" }).onConflictDoNothing();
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
        abgeschlossenAm: a.status === "abgeschlossen" ? new Date(a.endDatum) : null,
        startDatum: new Date(a.startDatum),
        endDatum: new Date(a.endDatum),
        kontakt: a.kontakt,
        lieferadresse: a.lieferadresse ?? null, // ABI26X bewusst ohne: zeigt Hinweis und Erinnerung (Paket 11)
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
        uebergebenAm: b.uebergebenAm ? new Date(b.uebergebenAm) : null,
        kassiertAm: b.kassiertAm ? new Date(b.kassiertAm) : null,
        zugriffsToken: `demo-${b.id.toLowerCase()}`,
      })),
    )
    .onConflictDoNothing();
}

// Nur im Demo-Modus: alles löschen und neu anlegen – in einer Transaktion, damit nie ein halber Zustand sichtbar ist.
export async function demoZuruecksetzen(d: DB) {
  if (!demoAktiv()) throw new Error("Zurücksetzen ist nur im Demo-Modus erlaubt.");
  await d.transaction(async (tx) => {
    await tx.delete(zahlungen);
    await tx.delete(rechnungen);
    await tx.delete(rechnungsZaehler);
    await tx.delete(bestellungen);
    await tx.delete(teilnehmer);
    await tx.delete(praemien);
    await tx.delete(aktionen);
    await tx.delete(werbende);
    await tx.delete(kontaktanfragen);
    await tx.delete(kampagnen);
    await kampagnenAnlegen(tx);
    await demoAnlegen(tx);
  });
}
