// Paket 16: Health-Check, Fehlerberichte ohne personenbezogene Daten, strukturiertes Logging, Mail-Protokoll,
// Staging (Mail-Umleitung, Band, nicht indexierbar), Konfigurationshinweise.
import { eq } from "drizzle-orm";
import { createElement, type ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/server/db";
import { mailLog } from "@/server/schema";
import { alsNutzer } from "../hilfen/adminSitzung";

const zustand = vi.hoisted(() => ({ kaputt: false }));
vi.mock("@/server/db", async () => {
  const echt = await import("../hilfen/testDb");
  return { db: () => (zustand.kaputt ? Promise.reject(new Error("connect ECONNREFUSED 10.0.0.5:5432")) : echt.db()) };
});
vi.mock("next/headers", () => import("../hilfen/adminSitzung"));
vi.mock("next/navigation", () => ({ usePathname: () => "/", useRouter: () => ({ push: () => {}, replace: () => {} }) }));

const DSN = "https://oeffentlich123@o1.ingest.de.sentry.io/42";
// Erfundene personenbezogene Daten aus dem Testfehler – nichts davon darf den Server verlassen.
// Ziffernfolgen mit Leerzeichen, damit zufällige Hex-IDs im Bericht (event_id, Anfrage-ID) nicht zufällig passen.
const VERBOTEN = ["erika", "example.org", "170 1234567", "DE89", "3704 0044", "Ab3dEf6", "geheim"];

let gesendet: { url: string; body: string }[] = [];
beforeEach(() => {
  gesendet = [];
  zustand.kaputt = false;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      gesendet.push({ url: String(url), body: String(init.body) });
      return new Response("{}", { status: 200 });
    }),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const ereignis = (i = 0) => JSON.parse(gesendet[i].body.split("\n")[2]);

describe("GET /api/health", () => {
  it("200 mit Status, Version und Umgebung, wenn die Datenbank antwortet", async () => {
    vi.stubEnv("UMGEBUNG", "staging");
    vi.stubEnv("VERCEL_GIT_COMMIT_SHA", "abcdef1234567890");
    const { GET } = await import("@/app/api/health/route");
    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const json = await res.json();
    expect(json).toMatchObject({ status: "ok", datenbank: "ok", umgebung: "staging", commit: "abcdef123456" });
    expect(json.version).toMatch(/^\d+\.\d+\.\d+/);
  });

  it("503, wenn die Datenbank nicht erreichbar ist – ohne Verbindungsdetails", async () => {
    zustand.kaputt = true;
    const fehlerLog = vi.spyOn(console, "error").mockImplementation(() => {});
    const { GET, HEAD } = await import("@/app/api/health/route");
    const res = await GET();
    expect(res.status).toBe(503);
    const text = await res.text();
    expect(JSON.parse(text)).toMatchObject({ status: "fehler", datenbank: "nicht erreichbar" });
    expect(text).not.toContain("10.0.0.5");
    expect((await HEAD()).status).toBe(503);
    expect(fehlerLog).toHaveBeenCalled();
  });
});

describe("Fehlerberichte", () => {
  it("Testfehler (Admin) kommt beim Fehlerdienst an – ohne personenbezogene Daten", async () => {
    vi.stubEnv("FEHLER_DSN", DSN);
    vi.stubEnv("UMGEBUNG", "produktion");
    const logZeilen: string[] = [];
    vi.spyOn(console, "error").mockImplementation((z: string) => void logZeilen.push(z));
    await alsNutzer("admin");
    const { POST } = await import("@/app/api/admin/betrieb/route");
    const res = await POST(new Request("http://x/api/admin/betrieb", { method: "POST", body: JSON.stringify({ aktion: "testfehler" }) }));

    expect(res.status).toBe(500);
    const anfrageId = res.headers.get("x-anfrage-id");
    expect(anfrageId).toBeTruthy();
    expect((await res.json()).fehler).toContain(`Fehlernummer ${anfrageId}`);

    expect(gesendet).toHaveLength(1);
    expect(gesendet[0].url).toBe("https://o1.ingest.de.sentry.io/api/42/envelope/");
    for (const wort of VERBOTEN) expect(gesendet[0].body).not.toContain(wort);
    const e = ereignis();
    expect(e.environment).toBe("produktion");
    expect(e.tags).toMatchObject({ quelle: "server", anfrage_id: anfrageId });
    expect(e.exception.values[0].value).toContain("Testfehler aus dem internen Bereich");
    expect(e.exception.values[0].stacktrace.frames.length).toBeGreaterThan(0);
    expect(e).not.toHaveProperty("user");
    expect(e).not.toHaveProperty("request");

    // Strukturiertes Log: eine JSON-Zeile mit Anfrage-ID, ebenfalls bereinigt
    const zeile = JSON.parse(logZeilen.find((z) => z.includes("api_fehler"))!);
    expect(zeile).toMatchObject({ stufe: "fehler", ereignis: "api_fehler", anfrageId, umgebung: "produktion" });
    for (const wort of VERBOTEN) expect(JSON.stringify(zeile)).not.toContain(wort);
  });

  it("erwartete Ablehnungen werden nicht gemeldet", async () => {
    vi.stubEnv("FEHLER_DSN", DSN);
    await alsNutzer("nur_lesen");
    const { POST } = await import("@/app/api/admin/betrieb/route");
    const res = await POST(new Request("http://x", { method: "POST", body: JSON.stringify({ aktion: "testfehler" }) }));
    expect(res.status).toBe(403);
    expect(gesendet).toHaveLength(0);
  });

  it("FEHLERBERICHTE=aus oder ohne DSN: nichts wird gesendet", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { meldeFehler } = await import("@/server/fehlerbericht");
    expect(await meldeFehler(new Error("x"), { quelle: "test" })).toBe(false);
    vi.stubEnv("FEHLER_DSN", DSN);
    vi.stubEnv("FEHLERBERICHTE", "aus");
    expect(await meldeFehler(new Error("x"), { quelle: "test" })).toBe(false);
    expect(gesendet).toHaveLength(0);
  });

  it("Client-Fehler über /api/fehler: bereinigt weitergeleitet, Pfad ohne Schlüssel", async () => {
    vi.stubEnv("FEHLER_DSN", DSN);
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const { POST } = await import("@/app/api/fehler/route");
    const body = {
      typ: "TypeError",
      meldung: "Cannot read properties of undefined (erika.musterfrau@example.org)",
      stack: "TypeError: x\n    at Bestellen (https://www.example.org/_next/static/chunks/app.js?k=geheim:1:2345)",
      pfad: "/bestellung/Ab3dEf6hIj9kLm2nOp5qRs?k=geheim",
    };
    const res = await POST(new Request("http://x/api/fehler", { method: "POST", body: JSON.stringify(body) }));
    expect(res.status).toBe(204);
    expect(gesendet).toHaveLength(1);
    const e = ereignis();
    expect(e.platform).toBe("javascript");
    expect(e.tags.route).toBe("/bestellung/[schluessel]");
    expect(e.exception.values[0].stacktrace.frames[0]).toMatchObject({ function: "Bestellen", lineno: 1, colno: 2345 });
    for (const wort of ["erika", "geheim", "Ab3dEf6"]) expect(gesendet[0].body).not.toContain(wort);
  });

  it("Client-Fehler ohne aktiven Fehlerdienst: 204, nichts gesendet", async () => {
    const { POST } = await import("@/app/api/fehler/route");
    const res = await POST(new Request("http://x/api/fehler", { method: "POST", body: "{}" }));
    expect(res.status).toBe(204);
    expect(gesendet).toHaveLength(0);
  });

  it("onRequestError meldet nur das Routen-Muster", async () => {
    vi.stubEnv("FEHLER_DSN", DSN);
    vi.stubEnv("NEXT_RUNTIME", "nodejs");
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { onRequestError } = await import("@/instrumentation");
    await onRequestError(new Error("Render kaputt"), {}, { routePath: "/aktion/[code]", routeType: "render" });
    expect(ereignis().tags).toMatchObject({ quelle: "render", route: "/aktion/[code]" });
  });
});

describe("Mail-Protokoll", () => {
  it("jede Mail wird ohne Adresse protokolliert; Fehler nur als Code", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("SMTP_HOST", "127.0.0.1");
    vi.stubEnv("SMTP_PORT", "1"); // nichts lauscht → Verbindung abgelehnt
    const { kontaktMail, sendeMailSicher } = await import("@/server/mail");
    const status = await sendeMailSicher(kontaktMail({ name: "Erika Musterfrau", email: "erika@example.org", gruppe: "", nachricht: "Hallo" }));
    expect(status).toBe("fehler");

    const d = await db();
    const [z] = await d.select().from(mailLog).where(eq(mailLog.art, "kontaktanfrage"));
    expect(z).toMatchObject({ empfaenger: "team", betreff: "Kontaktanfrage", status: "fehler", umgeleitet: false });
    expect(z.fehler).toMatch(/^E[A-Z]+$/);
    expect(JSON.stringify(z)).not.toMatch(/erika|example\.org/i);
  });

  it("Admin-Seite zeigt fehlgeschlagene Mails (Filter) und Zählung der letzten 7 Tage", async () => {
    await alsNutzer("nur_lesen");
    const { GET } = await import("@/app/api/admin/betrieb/route");
    const res = await GET(new Request("http://x/api/admin/betrieb?nurFehler=1"));
    expect(res.status).toBe(200);
    const daten = await res.json();
    expect(daten.mails.eintraege.length).toBeGreaterThan(0);
    expect(daten.mails.eintraege.every((m: { status: string }) => m.status === "fehler")).toBe(true);
    expect(daten.mails.letzte7Tage.fehler).toBeGreaterThan(0);
    expect(daten.datenbank.ok).toBe(true);
  });

  it("Testmail nur mit Rolle admin", async () => {
    await alsNutzer("team");
    const { POST } = await import("@/app/api/admin/betrieb/route");
    const res = await POST(new Request("http://x", { method: "POST", body: JSON.stringify({ aktion: "testmail" }) }));
    expect(res.status).toBe(403);
  });

  it("Löschfrist löscht alte Einträge des Mail-Protokolls", async () => {
    const d = await db();
    await d.insert(mailLog).values({ id: "m_alt", art: "testmail", empfaenger: "intern", betreff: "alt", status: "versendet", zeitpunkt: new Date(Date.now() - 400 * 86_400_000) });
    const { loeschfristAnwenden } = await import("@/server/loeschen");
    const ergebnis = await loeschfristAnwenden();
    expect(ergebnis.mailProtokoll).toBeGreaterThanOrEqual(1);
    expect(await d.select().from(mailLog).where(eq(mailLog.id, "m_alt"))).toEqual([]);
  });
});

describe("Staging", () => {
  it("Mails gehen nur an STAGING_MAIL_AN, mit [Staging] im Betreff", async () => {
    const { stagingZiel, testMail } = await import("@/server/mail");
    const m = { ...testMail("echt@example.org"), antwortAn: "team@example.org" };
    expect(stagingZiel(m, {})).toBeNull();
    const u = stagingZiel(m, { STAGING_MAIL_AN: "test@team.example" })!;
    expect(u.an).toBe("test@team.example");
    expect(u.antwortAn).toBeUndefined();
    expect(u.betreff).toMatch(/^\[Staging\] /);
    expect(u.text).not.toContain("echt@example.org");
  });

  it("ohne STAGING_MAIL_AN wird mit SMTP nichts versendet", async () => {
    vi.stubEnv("UMGEBUNG", "staging");
    vi.stubEnv("SMTP_HOST", "127.0.0.1");
    vi.stubEnv("SMTP_PORT", "1");
    vi.stubEnv("STAGING_MAIL_AN", "");
    const { sendeMailSicher, testMail } = await import("@/server/mail");
    expect(await sendeMailSicher(testMail("echt@example.org"))).toBe("unterdrueckt");
  });

  it("Band oben auf jeder Seite, nur auf Staging", async () => {
    const { default: Layout } = (await import("@/app/layout")) as { default: ComponentType<{ children: null }> };
    expect(renderToStaticMarkup(createElement(Layout, { children: null }))).not.toContain("TESTUMGEBUNG");
    vi.stubEnv("UMGEBUNG", "staging");
    expect(renderToStaticMarkup(createElement(Layout, { children: null }))).toContain("TESTUMGEBUNG");
  });

  it("nicht indexierbar, auch mit NEXT_PUBLIC_INDEXIERUNG=true", async () => {
    vi.stubEnv("NEXT_PUBLIC_INDEXIERUNG", "true");
    vi.stubEnv("UMGEBUNG", "staging");
    vi.resetModules();
    const { default: robots } = await import("@/app/robots");
    expect(robots().rules).toEqual([{ userAgent: "*", disallow: "/" }]);
    vi.stubEnv("UMGEBUNG", "produktion");
    vi.resetModules();
    const { default: robotsProd } = await import("@/app/robots");
    expect(JSON.stringify(robotsProd().rules)).toContain('"allow":"/"');
  });
});

describe("Konfigurationshinweise", () => {
  it("nennt fehlende oder falsche Einstellungen je Umgebung", async () => {
    const { konfigHinweise } = await import("@/server/betrieb");
    expect(konfigHinweise({ UMGEBUNG: "lokal" })).toEqual([]);
    const staging = konfigHinweise({ UMGEBUNG: "staging", FEHLER_DSN: "https://k@o1.ingest.sentry.io/1" }).join(" ");
    expect(staging).toContain("STAGING_MAIL_AN");
    expect(staging).toContain("nicht in der EU");
    const prod = konfigHinweise({ UMGEBUNG: "produktion", NEXT_PUBLIC_PROTOTYP: "true", STAGING_MAIL_AN: "x@y.de" }).join(" ");
    expect(prod).toContain("NEXT_PUBLIC_PROTOTYP");
    expect(prod).toContain("CRON_SECRET");
    expect(prod).toContain("STAGING_MAIL_AN ist gesetzt");
    const fertig = konfigHinweise({
      UMGEBUNG: "produktion",
      DATABASE_URL: "postgres://x",
      SMTP_HOST: "smtp.x",
      MAIL_ABSENDER: "S <noreply@x.de>",
      CRON_SECRET: "x".repeat(32),
      NEXT_PUBLIC_SITE_URL: "https://x.de",
      FEHLER_DSN: DSN,
      NEXT_PUBLIC_PROTOTYP: "false",
    });
    expect(fertig).toEqual([]);
  });
});
