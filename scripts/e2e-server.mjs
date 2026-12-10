// Server für die Browser-Tests (Paket 17, tests/e2e/): Produktions-Build im Betriebsmodus gegen eine Wegwerf-Datenbank
// im Arbeitsspeicher (PGlite über pglite-socket). Playwright startet das Skript selbst (playwright.config.ts → webServer).
// Aufruf: node scripts/e2e-server.mjs <port> [--ohne-build]
//
// Eigener Build-Ordner (.next-e2e), damit weder .daten/ noch .next/ angefasst werden. Mails landen wie lokal in
// postausgang/ (die Tests lesen daraus den Bestätigungslink) und werden beim Beenden wieder entfernt.
//
// Testhilfe (nur hier, nie im Betrieb): Auf <port>+1 nimmt eine Steuerung „POST /bestellschluss?code=CODE“ an und legt den
// Bestellschluss der Aktion eine Minute in die Vergangenheit – so wie im Betrieb nach 21 Tagen (tests/e2e/kernablauf.spec.ts).
// Sie schreibt direkt in die PGlite-Instanz, weil der Socket nur eine Verbindung erlaubt (die hat der Server).
import { spawn } from "node:child_process";
import { existsSync, readdirSync, rmSync } from "node:fs";
import { createServer as httpServer } from "node:http";
import { createServer } from "node:net";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";

const webPort = Number(process.argv[2] ?? 3210);
const NEXT = "node_modules/next/dist/bin/next";
const DIST = ".next-e2e";

const freierPort = () =>
  new Promise((ok) => {
    const s = createServer().listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => ok(port));
    });
  });

const ausfuehren = (args, env) =>
  new Promise((ok, fehler) => {
    const p = spawn(process.execPath, args, { env, stdio: "inherit" });
    p.on("exit", (code) => (code === 0 ? ok() : fehler(new Error(`node ${args.join(" ")} endete mit ${code}`))));
  });

const postausgang = () => {
  try {
    return new Set(readdirSync("postausgang"));
  } catch {
    return new Set();
  }
};
const mailsVorher = postausgang();

const pglite = new PGlite();
const dbPort = await freierPort();
const dbServer = new PGLiteSocketServer({ db: pglite, port: dbPort, host: "127.0.0.1" });
await dbServer.start();

const env = {
  ...process.env,
  DATABASE_URL: `postgresql://postgres:postgres@127.0.0.1:${dbPort}/postgres?sslmode=disable`,
  DB_POOL_MAX: "1",
  NEXT_PUBLIC_PROTOTYP: "false",
  DEMO_DATEN: "false",
  NEXT_DIST_DIR: DIST,
  NEXT_PUBLIC_SITE_URL: `http://127.0.0.1:${webPort}`,
  NEXT_TELEMETRY_DISABLED: "1",
  SMTP_HOST: "",
  // Kernablauf-Test: erster Admin (Anmeldelink kommt in postausgang/) und Absenderdaten, damit sich eine Rechnung stellen lässt
  ADMIN_ERSTE_EMAIL: "team@example.org",
  RECHNUNG_ABSENDER_NAME: "Sparschwabe Test",
  RECHNUNG_ABSENDER_ANSCHRIFT: "Teststraße 1, 70173 Stuttgart",
  RECHNUNG_STEUERNUMMER: "99/999/99999",
  RECHNUNG_UST_ID: "",
  RECHNUNG_KONTOINHABER: "Sparschwabe Test",
  RECHNUNG_IBAN: "DE89370400440532013000",
  RECHNUNG_KLEINUNTERNEHMER: "false",
};

const steuerung = httpServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? "/", "http://127.0.0.1");
    if (req.method !== "POST" || url.pathname !== "/bestellschluss") return res.writeHead(404).end();
    const code = (url.searchParams.get("code") ?? "").toUpperCase();
    const r = await pglite.query("update aktionen set end_datum = now() - interval '1 minute' where code = $1", [code]);
    res.writeHead(r.affectedRows ? 204 : 404).end();
  } catch (e) {
    res.writeHead(500).end(String(e));
  }
}).listen(webPort + 1, "127.0.0.1");

let server;
let beendet = false;
async function beenden(code) {
  if (beendet) return;
  beendet = true;
  if (server?.pid && server.exitCode === null) {
    const weg = new Promise((ok) => server.on("exit", ok));
    if (process.platform === "win32") spawn("taskkill", ["/pid", String(server.pid), "/T", "/F"], { stdio: "ignore" });
    else server.kill();
    await weg;
  }
  steuerung.close();
  await dbServer.stop().catch(() => {});
  await pglite.close().catch(() => {});
  for (const datei of postausgang()) if (!mailsVorher.has(datei)) rmSync(`postausgang/${datei}`, { force: true });
  process.exit(code);
}
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(signal, () => beenden(0));

try {
  await ausfuehren(["scripts/migrate.mjs"], env);
  if (!process.argv.includes("--ohne-build") || !existsSync(`${DIST}/BUILD_ID`)) await ausfuehren([NEXT, "build"], env);
  server = spawn(process.execPath, [NEXT, "start", "-p", String(webPort), "-H", "127.0.0.1"], { env, stdio: "inherit" });
  server.on("exit", () => beenden(0));
} catch (e) {
  console.error(e);
  await beenden(1);
}
