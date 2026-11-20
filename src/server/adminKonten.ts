// Persönliche Konten des internen Bereichs (Paket 09): Anmeldung per E-Mail-Link, Sitzungen in der Datenbank,
// Nutzerverwaltung und Änderungsprotokoll. Schlüssel aus Mail und Cookie werden nur als SHA-256-Hash gespeichert.
import { createHash, randomBytes } from "node:crypto";
import { and, count, desc, eq, gt, isNull, lt, ne, sql } from "drizzle-orm";
import { ADMIN_ROLLEN, type AdminNutzer, type AdminRolle, type ProtokollAktion, type ProtokollDaten, type TeamDaten } from "@/data/admin";
import type { TeamKurz } from "@/data/api";
import { ANMELDELINK_MINUTEN, GERAET_MERKEN_TAGE, SITZUNG_STUNDEN } from "@/lib/adminAuth";
import { neueId } from "@/lib/utils";
import { db } from "./db";
import { Ablehnung } from "./repo";
import { adminAnmeldelinks, adminNutzer, adminSitzungen, protokoll } from "./schema";

type NutzerRow = typeof adminNutzer.$inferSelect;

const zuNutzer = (r: NutzerRow): AdminNutzer => ({ ...r, erstellt: r.erstellt.toISOString() });
const hash = (schluessel: string) => createHash("sha256").update(schluessel).digest("hex");
const neuerSchluessel = () => randomBytes(32).toString("base64url");
const normal = (email: string) => email.trim().toLowerCase();

// ---------- Anmeldung ----------

// Nur für aktive Konten; sonst null (die Antwort an den Browser ist in beiden Fällen gleich).
export async function anmeldelinkAnfordern(email: string, jetzt = new Date()): Promise<{ nutzer: AdminNutzer; schluessel: string } | null> {
  const d = await db();
  // Alte Links nebenbei wegräumen
  await d.delete(adminAnmeldelinks).where(lt(adminAnmeldelinks.ablauf, new Date(jetzt.getTime() - 86_400_000)));
  const [row] = await d.select().from(adminNutzer).where(and(sql`lower(${adminNutzer.email}) = ${normal(email)}`, eq(adminNutzer.aktiv, true)));
  if (!row) return null;
  const schluessel = neuerSchluessel();
  await d.insert(adminAnmeldelinks).values({ hash: hash(schluessel), nutzerId: row.id, ablauf: new Date(jetzt.getTime() + ANMELDELINK_MINUTEN * 60_000) });
  return { nutzer: zuNutzer(row), schluessel };
}

// Link einlösen: einmal verwendbar (atomar), nur innerhalb der Frist, nur für aktive Konten. Ergebnis ist eine neue Sitzung.
// merken = „Dieses Gerät merken“: Sitzung gilt GERAET_MERKEN_TAGE statt SITZUNG_STUNDEN.
export async function anmeldelinkEinloesen(schluessel: string, jetzt = new Date(), merken = false) {
  const d = await db();
  const [link] = await d
    .update(adminAnmeldelinks)
    .set({ verwendetAm: jetzt })
    .where(and(eq(adminAnmeldelinks.hash, hash(schluessel)), isNull(adminAnmeldelinks.verwendetAm), gt(adminAnmeldelinks.ablauf, jetzt)))
    .returning({ nutzerId: adminAnmeldelinks.nutzerId });
  const ungueltig = new Ablehnung(401, "Der Anmeldelink ist abgelaufen oder wurde schon verwendet. Bitte fordere einen neuen an.");
  if (!link) throw ungueltig;
  const [row] = await d.select().from(adminNutzer).where(and(eq(adminNutzer.id, link.nutzerId), eq(adminNutzer.aktiv, true)));
  if (!row) throw ungueltig;
  const nutzer = zuNutzer(row);
  const sitzung = await sitzungErzeugen(nutzer.id, jetzt, merken);
  await protokollieren(nutzer, "angemeldet");
  return { nutzer, sitzung };
}

// ---------- Sitzungen ----------

const MERKEN_MS = GERAET_MERKEN_TAGE * 86_400_000;

export async function sitzungErzeugen(nutzerId: string, jetzt = new Date(), merken = false): Promise<{ wert: string; ablauf: Date }> {
  const d = await db();
  await d.delete(adminSitzungen).where(lt(adminSitzungen.ablauf, jetzt)); // abgelaufene wegräumen
  const wert = neuerSchluessel();
  const ablauf = new Date(jetzt.getTime() + (merken ? MERKEN_MS : SITZUNG_STUNDEN * 3_600_000));
  await d.insert(adminSitzungen).values({ hash: hash(wert), nutzerId, ablauf, gemerkt: merken });
  return { wert, ablauf };
}

// Für die Middleware: wie nutzerZurSitzung, verlängert aber gemerkte Sitzungen bei Nutzung wieder auf
// GERAET_MERKEN_TAGE (höchstens einmal am Tag). verlaengertBis ist dann der neue Ablauf fürs Cookie.
export async function sitzungPruefen(wert: string, jetzt = new Date()): Promise<{ nutzer: AdminNutzer; verlaengertBis: Date | null } | null> {
  const d = await db();
  const [row] = await d
    .select({ n: adminNutzer, ablauf: adminSitzungen.ablauf, gemerkt: adminSitzungen.gemerkt })
    .from(adminSitzungen)
    .innerJoin(adminNutzer, eq(adminNutzer.id, adminSitzungen.nutzerId))
    .where(and(eq(adminSitzungen.hash, hash(wert)), gt(adminSitzungen.ablauf, jetzt), eq(adminNutzer.aktiv, true)));
  if (!row) return null;
  let verlaengertBis: Date | null = null;
  if (row.gemerkt && row.ablauf.getTime() < jetzt.getTime() + MERKEN_MS - 86_400_000) {
    verlaengertBis = new Date(jetzt.getTime() + MERKEN_MS);
    await d.update(adminSitzungen).set({ ablauf: verlaengertBis }).where(eq(adminSitzungen.hash, hash(wert)));
  }
  return { nutzer: zuNutzer(row.n), verlaengertBis };
}

// Gültige Sitzung eines aktiven Kontos → Nutzer, sonst null. Deaktivieren oder Widerrufen wirkt damit sofort.
export async function nutzerZurSitzung(wert: string | undefined, jetzt = new Date()): Promise<AdminNutzer | null> {
  if (!wert) return null;
  const d = await db();
  const [row] = await d
    .select({ n: adminNutzer })
    .from(adminSitzungen)
    .innerJoin(adminNutzer, eq(adminNutzer.id, adminSitzungen.nutzerId))
    .where(and(eq(adminSitzungen.hash, hash(wert)), gt(adminSitzungen.ablauf, jetzt), eq(adminNutzer.aktiv, true)));
  return row ? zuNutzer(row.n) : null;
}

export async function sitzungBeenden(wert: string) {
  const d = await db();
  await d.delete(adminSitzungen).where(eq(adminSitzungen.hash, hash(wert)));
}

export async function sitzungenBeenden(nutzerId: string): Promise<number> {
  const d = await db();
  return (await d.delete(adminSitzungen).where(eq(adminSitzungen.nutzerId, nutzerId)).returning({ h: adminSitzungen.hash })).length;
}

// ---------- Nutzerverwaltung ----------

export async function teamLaden(jetzt = new Date()): Promise<TeamDaten> {
  const d = await db();
  const [rows, sitzungen] = await Promise.all([
    d.select().from(adminNutzer).orderBy(desc(adminNutzer.aktiv), adminNutzer.name),
    d.select({ nutzerId: adminSitzungen.nutzerId, n: count() }).from(adminSitzungen).where(gt(adminSitzungen.ablauf, jetzt)).groupBy(adminSitzungen.nutzerId),
  ]);
  const proNutzer = new Map(sitzungen.map((s) => [s.nutzerId, s.n]));
  return { nutzer: rows.map((r) => ({ ...zuNutzer(r), sitzungen: proNutzer.get(r.id) ?? 0 })) };
}

const rollePruefen = (rolle: unknown): AdminRolle => {
  if (!ADMIN_ROLLEN.includes(rolle as AdminRolle)) throw new Ablehnung(400, "Ungültige Rolle.");
  return rolle as AdminRolle;
};

export async function nutzerAnlegen(daten: { name: string; email: string; rolle: unknown; telefon?: string }): Promise<AdminNutzer> {
  const rolle = rollePruefen(daten.rolle);
  if (daten.name.length < 2) throw new Ablehnung(400, "Bitte einen Namen angeben.");
  const d = await db();
  const [row] = await d
    .insert(adminNutzer)
    .values({ id: neueId("an"), name: daten.name, email: normal(daten.email), telefon: daten.telefon ?? "", rolle })
    .onConflictDoNothing()
    .returning();
  if (!row) throw new Ablehnung(409, "Diese E-Mail-Adresse hat schon ein Konto.");
  return zuNutzer(row);
}

// Rolle, Name, Telefon oder aktiv ändern. Deaktivieren beendet alle Sitzungen. Es bleibt immer mindestens ein aktiver Admin.
export async function nutzerAendern(id: string, aenderung: { name?: string; telefon?: string; rolle?: unknown; aktiv?: boolean }) {
  const rolle = aenderung.rolle === undefined ? undefined : rollePruefen(aenderung.rolle);
  if (aenderung.name !== undefined && aenderung.name.length < 2) throw new Ablehnung(400, "Bitte einen Namen angeben.");
  const d = await db();
  return d.transaction(async (tx) => {
    // Sperre auf allen Admin-Zeilen: zwei gleichzeitige Änderungen können nicht gemeinsam den letzten Admin entfernen.
    await tx.select({ id: adminNutzer.id }).from(adminNutzer).where(eq(adminNutzer.rolle, "admin")).for("update");
    const [vorher] = await tx.select().from(adminNutzer).where(eq(adminNutzer.id, id)).for("update");
    if (!vorher) throw new Ablehnung(404, "Dieses Konto gibt es nicht.");
    const nachher = { name: aenderung.name ?? vorher.name, telefon: aenderung.telefon ?? vorher.telefon, rolle: rolle ?? vorher.rolle, aktiv: aenderung.aktiv ?? vorher.aktiv };
    if (vorher.rolle === "admin" && vorher.aktiv && (nachher.rolle !== "admin" || !nachher.aktiv)) {
      const [{ n }] = await tx
        .select({ n: count() })
        .from(adminNutzer)
        .where(and(eq(adminNutzer.rolle, "admin"), eq(adminNutzer.aktiv, true), ne(adminNutzer.id, id)));
      if (n === 0) throw new Ablehnung(409, "Es muss mindestens ein aktiver Admin bleiben.");
    }
    const [row] = await tx.update(adminNutzer).set(nachher).where(eq(adminNutzer.id, id)).returning();
    if (!nachher.aktiv) await tx.delete(adminSitzungen).where(eq(adminSitzungen.nutzerId, id));
    return { vorher: zuNutzer(vorher), nachher: zuNutzer(row) };
  });
}

// ---------- Protokoll ----------

// nutzer null = System (z. B. täglicher Lösch-Cron).
export async function protokollieren(
  nutzer: Pick<AdminNutzer, "id" | "name"> | null,
  aktion: ProtokollAktion,
  ziel: { aktionCode?: string; datensatz?: string; details?: Record<string, unknown> } = {},
) {
  const d = await db();
  await d.insert(protokoll).values({
    id: neueId("p"),
    nutzerId: nutzer?.id ?? null,
    nutzerName: nutzer?.name ?? "System",
    aktion,
    aktionCode: ziel.aktionCode?.toUpperCase() ?? null,
    datensatz: ziel.datensatz ?? null,
    details: ziel.details ?? {},
  });
}

const PROTOKOLL_MAX = 500;

export async function protokollLaden(filter: { aktion?: string; nutzerId?: string; aktionCode?: string } = {}): Promise<ProtokollDaten> {
  const d = await db();
  const bedingungen = [
    filter.aktion ? eq(protokoll.aktion, filter.aktion as ProtokollAktion) : undefined,
    filter.nutzerId ? eq(protokoll.nutzerId, filter.nutzerId) : undefined,
    filter.aktionCode ? eq(protokoll.aktionCode, filter.aktionCode.toUpperCase()) : undefined,
  ];
  const [rows, nutzer] = await Promise.all([
    d.select().from(protokoll).where(and(...bedingungen)).orderBy(desc(protokoll.zeitpunkt), desc(protokoll.id)).limit(PROTOKOLL_MAX + 1),
    d.select({ id: adminNutzer.id, name: adminNutzer.name }).from(adminNutzer).orderBy(adminNutzer.name),
  ]);
  return {
    eintraege: rows.slice(0, PROTOKOLL_MAX).map((r) => ({ ...r, zeitpunkt: r.zeitpunkt.toISOString() })),
    nutzer,
    begrenzt: rows.length > PROTOKOLL_MAX,
  };
}

// Teammitglieder für Anzeige und Auswahl als Ansprechpartner einer Aktion (Paket 10). Wählbar: aktiv, Rolle team oder admin.
export async function teamKurz(): Promise<TeamKurz[]> {
  const d = await db();
  const rows = await d.select().from(adminNutzer).orderBy(desc(adminNutzer.aktiv), adminNutzer.name);
  return rows.map((r) => ({ id: r.id, name: r.name, aktiv: r.aktiv, waehlbar: r.aktiv && r.rolle !== "nur_lesen" }));
}
