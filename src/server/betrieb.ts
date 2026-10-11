// Betrieb (Paket 16): Datenbankprüfung für /api/health, Konfigurationshinweise und Mail-Protokoll für den Admin.
import { desc, eq, gte, sql } from "drizzle-orm";
import type { BetriebDaten, MailLogEintrag, MailStatus } from "@/data/admin";
import { umgebung, version } from "@/lib/umgebung";
import { db } from "./db";
import { fehlerdienst } from "./fehlerbericht";
import { fehlerInfo, log } from "./log";
import { mailLog } from "./schema";

const DB_ZEITLIMIT_MS = 5000; // Neon braucht nach einer Ruhepause etwas, um aufzuwachen

// „select 1“ mit Zeitlimit. Wirft nie.
export async function datenbankPruefen(): Promise<{ ok: boolean; dauerMs: number }> {
  const start = Date.now();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const abfrage = (async () => {
      const d = await db();
      await d.execute(sql`select 1`);
    })();
    const zeitlimit = new Promise<never>((_, nein) => {
      timer = setTimeout(() => nein(new Error("Zeitlimit der Datenbank überschritten")), DB_ZEITLIMIT_MS);
    });
    await Promise.race([abfrage, zeitlimit]);
    return { ok: true, dauerMs: Date.now() - start };
  } catch (e) {
    log("fehler", "health_datenbank", { fehler: fehlerInfo(e) });
    return { ok: false, dauerMs: Date.now() - start };
  } finally {
    clearTimeout(timer);
  }
}

// Was vor dem Livegang bzw. in der aktuellen Umgebung noch fehlt oder falsch aussieht. Leer = alles in Ordnung.
export function konfigHinweise(env: Record<string, string | undefined> = process.env): string[] {
  const u = umgebung(env.UMGEBUNG);
  const h: string[] = [];
  const gesetzt = (n: string) => !!(env[n] ?? "").trim();
  if (!gesetzt("UMGEBUNG")) h.push("UMGEBUNG ist nicht gesetzt (gilt als „lokal“). Beim Hoster „staging“ bzw. „produktion“ eintragen.");
  if (u === "lokal") return h;
  if (!gesetzt("DATABASE_URL")) h.push("DATABASE_URL fehlt – ohne sie läuft nur die lokale Datenbank.");
  if (!gesetzt("SMTP_HOST")) h.push("SMTP_HOST fehlt – Mails werden nicht versendet.");
  if (!gesetzt("MAIL_ABSENDER")) h.push("MAIL_ABSENDER fehlt – Absender ist dann noreply@localhost.");
  if (!gesetzt("CRON_SECRET") || (env.CRON_SECRET ?? "").length < 16) h.push("CRON_SECRET fehlt oder ist kürzer als 16 Zeichen – Löschfrist und Erinnerungen laufen nicht.");
  if (!gesetzt("NEXT_PUBLIC_SITE_URL")) h.push("NEXT_PUBLIC_SITE_URL fehlt – Links in Mails zeigen auf localhost.");
  const dienst = fehlerdienst(env);
  if (!dienst) h.push("Kein Fehlerdienst (FEHLER_DSN) – Fehler stehen nur in den Logs des Hosters.");
  else if (dienst.host.endsWith("sentry.io") && !dienst.host.endsWith(".de.sentry.io")) h.push(`Fehlerdienst ${dienst.host} liegt nicht in der EU – Sentry-Projekt in der Region EU (ingest.de.sentry.io) anlegen.`);
  if (u === "staging") {
    if (!gesetzt("STAGING_MAIL_AN")) h.push("STAGING_MAIL_AN fehlt – auf Staging werden mit SMTP gar keine Mails versendet.");
    if (env.NEXT_PUBLIC_INDEXIERUNG === "true") h.push("NEXT_PUBLIC_INDEXIERUNG=true wird auf Staging ignoriert (Staging ist nie indexierbar).");
  }
  if (u === "produktion") {
    if (env.NEXT_PUBLIC_PROTOTYP !== "false") h.push("NEXT_PUBLIC_PROTOTYP ist nicht „false“ – die Seite zeigt Prototyp-Hinweise.");
    if (env.DEMO_DATEN === "true") h.push("DEMO_DATEN=true – im Betrieb keine Demo-Aktionen.");
    if (gesetzt("STAGING_MAIL_AN")) h.push("STAGING_MAIL_AN ist gesetzt, wirkt in Produktion aber nicht – Variable entfernen.");
  }
  return h;
}

const MAIL_GRENZE = 200;

export async function betriebLaden(filter: { nurFehler?: boolean } = {}, jetzt = new Date()): Promise<BetriebDaten> {
  const d = await db();
  const [datenbank, zeilen, zaehlung] = await Promise.all([
    datenbankPruefen(),
    d
      .select()
      .from(mailLog)
      .where(filter.nurFehler ? eq(mailLog.status, "fehler") : undefined)
      .orderBy(desc(mailLog.zeitpunkt))
      .limit(MAIL_GRENZE + 1),
    d
      .select({ status: mailLog.status, anzahl: sql<number>`count(*)::int` })
      .from(mailLog)
      .where(gte(mailLog.zeitpunkt, new Date(jetzt.getTime() - 7 * 86_400_000)))
      .groupBy(mailLog.status),
  ]);
  const letzte7Tage: Record<MailStatus, number> = { versendet: 0, postausgang: 0, fehler: 0, unterdrueckt: 0 };
  for (const z of zaehlung) letzte7Tage[z.status] = Number(z.anzahl);
  const eintraege: MailLogEintrag[] = zeilen.slice(0, MAIL_GRENZE).map((z) => ({ ...z, zeitpunkt: z.zeitpunkt.toISOString() }));
  const v = version();
  const dienst = fehlerdienst();
  const absender = process.env.MAIL_ABSENDER ?? "";
  return {
    umgebung: umgebung(),
    version: v.version,
    commit: v.commit,
    datenbank: { ...datenbank, art: process.env.DATABASE_URL ? "postgres" : "pglite" },
    fehlerdienst: { aktiv: !!dienst, host: dienst?.host ?? null },
    mail: { smtp: !!process.env.SMTP_HOST, absender: absender.match(/@([^>\s]+)/)?.[1] ?? "", stagingAn: !!process.env.STAGING_MAIL_AN?.trim() },
    hinweise: konfigHinweise(),
    mails: { eintraege, letzte7Tage, begrenzt: zeilen.length > MAIL_GRENZE },
  };
}

// Absichtlich mit erfundenen personenbezogenen Daten: Im Fehlerdienst darf davon nichts ankommen.
export const TESTFEHLER_TEXT =
  "Testfehler aus dem internen Bereich – Bestellung von erika.musterfrau@example.org, Tel. +49 170 1234567, IBAN DE89 3704 0044 0532 0130 00, Link /bestellung/Ab3dEf6hIj9kLm2nOp5qRs?k=geheimer-schluessel-123";
