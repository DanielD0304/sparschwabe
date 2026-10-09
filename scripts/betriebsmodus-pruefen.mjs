// Prüft das ausgelieferte HTML im Betriebsmodus (Paket 08): Produktions-Build mit NEXT_PUBLIC_PROTOTYP=false und DEMO_DATEN=false,
// dann alle öffentlichen Seiten abrufen – auch Sammel-Link und Mitmachen-Seite einer frisch angelegten Aktion.
// Erlaubt sind die Wörter nur in den Rechtstexten selbst. Aufruf: npm run pruefe:betrieb (läuft auch in der CI),
// mit „-- --ohne-build“ ohne neuen Build.
//
// Nutzt eine Wegwerf-Datenbank im Arbeitsspeicher (PGlite über pglite-socket) und einen eigenen Build-Ordner (.next-betrieb),
// damit weder .daten/ noch .next/ angefasst werden.
import { spawn } from "node:child_process";
import { readdirSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";

const VERBOTEN = /Prototyp|Platzhalter|Demo|Arbeitstitel|fiktiv/i;
const RECHTSSEITEN = ["/impressum", "/datenschutz", "/nutzungsbedingungen", "/hinweise-bestellende"];
const SEITEN = ["/", "/so-funktioniert-es", "/faq", "/rechner", "/fuer-vereine", "/fuer-schulklassen", "/ueber-uns", "/kontakt", "/produkte", "/aktion-starten", "/aktion/link-anfordern"];
// Produktdaten (src/data/produkte.ts) sind laut Paket 07 noch Platzhalter und werden vor dem Start ersetzt – Produktseiten
// werden geprüft, ihre Funde aber nur als Hinweis gemeldet.
const PRODUKTSEITEN = ["/produkte/bambussocken", "/produkte/honig", "/produkte/schokolade"];

const freierPort = () =>
  new Promise((ok) => {
    const s = createServer().listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => ok(port));
    });
  });

// Node direkt starten (ohne Shell), Next über seine Startdatei
const NEXT = "node_modules/next/dist/bin/next";

function ausfuehren(args, env) {
  return new Promise((ok, fehler) => {
    const p = spawn(process.execPath, args, { env, stdio: "inherit" });
    p.on("exit", (code) => (code === 0 ? ok() : fehler(new Error(`node ${args.join(" ")} endete mit ${code}`))));
  });
}

// Sichtbarer Text ohne Tags, Skripte und Stile – aber inklusive Attributen wie alt, title, aria-label
function sichtbar(html) {
  const attribute = [...html.matchAll(/\s(?:alt|title|aria-label|placeholder)="([^"]*)"/g)].map((m) => m[1]).join(" ");
  const text = html
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<style[\s\S]*?<\/style>/g, " ")
    .replace(/<[^>]+>/g, " ");
  return `${text} ${attribute}`.replace(/&amp;/g, "&").replace(/\s+/g, " ");
}

const fundstellen = (text) =>
  [...text.matchAll(new RegExp(VERBOTEN.source, "gi"))].map((m) => `…${text.slice(Math.max(0, m.index - 50), m.index + 50)}…`);

// Mails der Test-Aktion landen ohne SMTP in postausgang/ – nach dem Lauf wieder entfernen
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

const webPort = await freierPort();
const env = {
  ...process.env,
  DATABASE_URL: `postgresql://postgres:postgres@127.0.0.1:${dbPort}/postgres?sslmode=disable`,
  DB_POOL_MAX: "1",
  NEXT_PUBLIC_PROTOTYP: "false",
  DEMO_DATEN: "false",
  NEXT_DIST_DIR: ".next-betrieb",
  NEXT_PUBLIC_SITE_URL: `http://127.0.0.1:${webPort}`,
  NEXT_TELEMETRY_DISABLED: "1",
  SMTP_HOST: "",
};

let server;
let fehlerGefunden = false;
try {
  await ausfuehren(["scripts/migrate.mjs"], env);
  // --ohne-build: vorhandenen Build in .next-betrieb wiederverwenden (zum schnellen Wiederholen)
  if (!process.argv.includes("--ohne-build")) await ausfuehren([NEXT, "build"], env);

  server = spawn(process.execPath, [NEXT, "start", "-p", String(webPort), "-H", "127.0.0.1"], { env, stdio: "inherit" });
  const basis = `http://127.0.0.1:${webPort}`;
  for (let i = 0; ; i++) {
    try {
      if ((await fetch(`${basis}/robots.txt`)).ok) break;
    } catch {}
    if (i > 120) throw new Error("Server startet nicht.");
    await new Promise((r) => setTimeout(r, 500));
  }

  // Eine echte Aktion anlegen und eine Person eintragen, um Sammel-Link und Mitmachen-Seite zu prüfen
  const json = (pfad, body) =>
    fetch(`${basis}${pfad}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then(async (r) => {
      if (!r.ok) throw new Error(`${pfad}: ${r.status} ${await r.text()}`);
      return r.json();
    });
  const anlage = await json("/api/aktionen", {
    gruppenname: "TSV Prüfstadt",
    typ: "verein",
    plz: "70173",
    projekt: "Neue Trikots",
    zielbetrag: 800,
    teilnehmerGeplant: 12,
    startDatum: new Date().toISOString(),
    kontakt: { name: "Kim Prüfer", email: "kim@example.org", telefon: "0711 123456" },
    volljaehrig: true,
    webseite: "",
    dauerMs: 60_000,
  });
  const code = anlage.code;
  const mitmachen = await json(`/api/s/${code}/teilnehmer`, { name: "Ben M.", webseite: "", dauerMs: 60_000 });

  const pruefen = [...SEITEN, `/s/${code}`, `/s/${code}?t=${mitmachen.teilnehmer.schluessel}`, `/mitmachen/${code}`, `/bestellung/unbekannt-1234567890abcdefghij`];
  const hinweise = [];
  for (const pfad of [...pruefen, ...PRODUKTSEITEN, ...RECHTSSEITEN]) {
    const res = await fetch(`${basis}${pfad}`);
    const html = await res.text();
    if (!res.ok) {
      console.error(`✗ ${pfad}: HTTP ${res.status}`);
      fehlerGefunden = true;
      continue;
    }
    const funde = fundstellen(sichtbar(html));
    if (RECHTSSEITEN.includes(pfad)) {
      console.log(`✓ ${pfad} (Rechtstext, ${funde.length} markierte Platzhalter)`);
    } else if (PRODUKTSEITEN.includes(pfad)) {
      if (funde.length) hinweise.push(`${pfad}: ${funde.length} Platzhalter in den Produktdaten (src/data/produkte.ts)`);
      console.log(`✓ ${pfad}${funde.length ? " (Produktdaten noch Platzhalter, siehe Hinweis)" : ""}`);
    } else if (funde.length) {
      fehlerGefunden = true;
      console.error(`✗ ${pfad}:\n   ${funde.join("\n   ")}`);
    } else {
      console.log(`✓ ${pfad}`);
    }
  }

  // Keine Demo-Beispiele, kein Demo-Reset ohne Demo-Modus
  const startseite = await fetch(`${basis}/api/oeffentlich`).then((r) => r.json());
  if (startseite.beispiele.length) {
    fehlerGefunden = true;
    console.error("✗ /api/oeffentlich liefert Demo-Beispiele");
  } else console.log("✓ /api/oeffentlich ohne Demo-Beispiele");
  const demoReset = await fetch(`${basis}/api/admin/demo-reset`, { method: "POST" });
  if (demoReset.ok) {
    fehlerGefunden = true;
    console.error("✗ Demo-Reset ist erreichbar");
  } else console.log(`✓ Demo-Reset gesperrt (HTTP ${demoReset.status})`);

  for (const h of hinweise) console.warn(`Hinweis: ${h}`);
} catch (e) {
  fehlerGefunden = true;
  console.error(e);
} finally {
  // next start kann Kindprozesse haben – unter Windows den ganzen Prozessbaum beenden
  if (server?.pid) {
    const beendet = new Promise((ok) => server.on("exit", ok));
    if (process.platform === "win32") spawn("taskkill", ["/pid", String(server.pid), "/T", "/F"], { stdio: "ignore" });
    else server.kill();
    await beendet;
  }
  await dbServer.stop();
  await pglite.close();
  for (const datei of postausgang()) if (!mailsVorher.has(datei)) rmSync(`postausgang/${datei}`);
}

if (fehlerGefunden) {
  console.error("\nBetriebsmodus-Prüfung fehlgeschlagen.");
  process.exit(1);
}
console.log("\nBetriebsmodus-Prüfung bestanden.");
process.exit(0);
