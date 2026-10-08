// Rate-Limits liegen in der Datenbank (Tabelle rate_limits) und gelten damit über Prozessgrenzen hinweg.
import { execFile } from "node:child_process";
import { createServer } from "node:net";
import path from "node:path";
import { promisify } from "node:util";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { clientIp, erlaubt } from "@/lib/rateLimit";

vi.mock("@/server/db", () => import("../hilfen/testDb"));

const ausfuehren = promisify(execFile);

describe("erlaubt (gemeinsamer Zähler in der Datenbank)", () => {
  it("lässt bis zur Grenze durch und sperrt danach", async () => {
    const ergebnisse = [];
    for (let i = 0; i < 4; i++) ergebnisse.push(await erlaubt("test:grenze", 3, 60_000));
    expect(ergebnisse).toEqual([true, true, true, false]);
  });

  it("zählt Schlüssel getrennt", async () => {
    expect(await erlaubt("test:a", 1, 60_000)).toBe(true);
    expect(await erlaubt("test:b", 1, 60_000)).toBe(true);
    expect(await erlaubt("test:a", 1, 60_000)).toBe(false);
  });

  it("beginnt nach Ablauf des Fensters von vorn", async () => {
    expect(await erlaubt("test:fenster", 1, 50)).toBe(true);
    expect(await erlaubt("test:fenster", 1, 50)).toBe(false);
    await new Promise((r) => setTimeout(r, 80));
    expect(await erlaubt("test:fenster", 1, 50)).toBe(true);
  });

  it("zählt gleichzeitige Anfragen korrekt (atomares Upsert)", async () => {
    const ergebnisse = await Promise.all(Array.from({ length: 10 }, () => erlaubt("test:parallel", 4, 60_000)));
    expect(ergebnisse.filter(Boolean)).toHaveLength(4);
  });
});

describe("Rate-Limit über zwei getrennte Prozesse (gleiche Datenbank)", () => {
  let pglite: PGlite;
  let server: PGLiteSocketServer;
  let verbindung: string;

  beforeAll(async () => {
    pglite = new PGlite();
    await migrate(drizzle(pglite), { migrationsFolder: path.join(process.cwd(), "drizzle") });
    const port = await freierPort();
    server = new PGLiteSocketServer({ db: pglite, host: "127.0.0.1", port, maxConnections: 4 });
    await server.start();
    verbindung = `postgresql://postgres@127.0.0.1:${port}/postgres?sslmode=disable`;
  });

  afterAll(async () => {
    await server?.stop();
    await pglite?.close();
  });

  const instanz = async (schluessel: string, max: number, anzahl: number) => {
    const skript = path.join(process.cwd(), "tests", "hilfen", "rateLimitInstanz.mjs");
    const { stdout } = await ausfuehren(process.execPath, [skript, verbindung, schluessel, String(max), String(anzahl)], { timeout: 30_000 });
    return JSON.parse(stdout) as { pid: number; erlaubt: boolean[] };
  };

  it("Instanz B sieht die Anfragen von Instanz A", async () => {
    const a = await instanz("mitmachen:203.0.113.7", 3, 2);
    const b = await instanz("mitmachen:203.0.113.7", 3, 2);
    expect(a.pid).not.toBe(b.pid);
    expect(a.erlaubt).toEqual([true, true]);
    expect(b.erlaubt).toEqual([true, false]);
  });

  it("gleichzeitige Instanzen überschreiten die Grenze gemeinsam nicht", async () => {
    const [a, b] = await Promise.all([instanz("kontakt:198.51.100.1", 5, 4), instanz("kontakt:198.51.100.1", 5, 4)]);
    expect([...a.erlaubt, ...b.erlaubt].filter(Boolean)).toHaveLength(5);
  });
});

describe("clientIp", () => {
  afterEach(() => vi.unstubAllEnvs());
  const anfrage = (kopf: Record<string, string>) => new Request("http://localhost/api", { headers: kopf });

  it("nimmt ohne Hoster-Angabe den letzten Eintrag von x-forwarded-for (vom eigenen Proxy angehängt)", () => {
    vi.stubEnv("VERCEL", "");
    expect(clientIp(anfrage({ "x-forwarded-for": "1.2.3.4, 10.0.0.9" }))).toBe("10.0.0.9");
    expect(clientIp(anfrage({ "x-real-ip": "10.0.0.5" }))).toBe("10.0.0.5");
    expect(clientIp(anfrage({}))).toBe("lokal");
  });

  it("nimmt auf Vercel die von Vercel gesetzte Adresse", () => {
    vi.stubEnv("VERCEL", "1");
    expect(clientIp(anfrage({ "x-vercel-forwarded-for": "5.6.7.8", "x-forwarded-for": "9.9.9.9" }))).toBe("5.6.7.8");
    expect(clientIp(anfrage({ "x-forwarded-for": "5.6.7.8, 9.9.9.9" }))).toBe("5.6.7.8");
  });

  it("nimmt IP_KOPFZEILE, wenn gesetzt", () => {
    vi.stubEnv("IP_KOPFZEILE", "CF-Connecting-IP");
    expect(clientIp(anfrage({ "cf-connecting-ip": "2001:db8::1", "x-forwarded-for": "9.9.9.9" }))).toBe("2001:db8::1");
  });

  it("verwirft Werte, die keine IP-Adresse sind", () => {
    vi.stubEnv("VERCEL", "");
    expect(clientIp(anfrage({ "x-forwarded-for": "<script>" }))).toBe("lokal");
  });
});

function freierPort(): Promise<number> {
  return new Promise((ok, fehler) => {
    const s = createServer();
    s.once("error", fehler);
    s.listen(0, "127.0.0.1", () => {
      const adresse = s.address();
      s.close(() => (typeof adresse === "object" && adresse ? ok(adresse.port) : fehler(new Error("Kein Port"))));
    });
  });
}
