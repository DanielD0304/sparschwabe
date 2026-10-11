// Ladezeit des Sammel-Links (Paket 17): startet den Produktions-Build wie die Browser-Tests (scripts/e2e-server.mjs,
// Wegwerf-Datenbank), legt eine Aktion an und misst
//   1. Lighthouse 12 mobil (Performance, Barrierefreiheit), je dreimal, Median – in Chromes „Headless Shell“ und im
//      vollen Chromium (headless). Die Werte unterscheiden sich lokal deutlich, siehe README „Ladezeit“.
//   2. „Bedienbar“: Zeit bis die Mengen-Knöpfe reagieren (React hat die Seite übernommen), mit 4× gedrosselter CPU
//      und gedrosseltem Netz (Slow 4G wie Lighthouse, normales 4G). Ziel: unter 2 Sekunden.
// Aufruf: npm run pruefe:ladezeit (mit „-- --ohne-build“ ohne neuen Build). Lighthouse wird per npx geholt;
// Browser: npx playwright install chromium (bringt die Headless Shell mit)
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { chromium } from "@playwright/test";

const PORT = 3299;
const basis = `http://127.0.0.1:${PORT}`;
const LAEUFE = 3;
const ZIEL = { performance: 90, accessibility: 90, bedienbarMs: 2000 };
// Playwright-Browser: Headless Shell liegt neben Chromium (…/chromium_headless_shell-<rev>/chrome-headless-shell-*/)
function headlessShell() {
  const chromiumOrdner = path.dirname(path.dirname(chromium.executablePath()));
  const ordner = chromiumOrdner.replace(/chromium-(\d+)$/, "chromium_headless_shell-$1");
  for (const unter of existsSync(ordner) ? readdirSync(ordner) : []) {
    for (const datei of ["chrome-headless-shell.exe", "chrome-headless-shell"]) {
      if (unter.startsWith("chrome-headless-shell") && existsSync(path.join(ordner, unter, datei))) return path.join(ordner, unter, datei);
    }
  }
  throw new Error("Chrome Headless Shell fehlt: npx playwright install chromium");
}
const BROWSER = [
  ["Headless Shell", {}, headlessShell(), ""],
  ["Chromium", { channel: "chromium" }, chromium.executablePath(), "--headless=new"],
];
const NETZE = [
  ["Slow 4G", 1.6, 150],
  ["4G", 9, 60],
];

// Mails der Mess-Aktion landen in postausgang/ – danach wieder entfernen (unter Windows endet der Server hart)
const postausgang = () => {
  try {
    return new Set(readdirSync("postausgang"));
  } catch {
    return new Set();
  }
};
const mailsVorher = postausgang();

const server = spawn(process.execPath, ["scripts/e2e-server.mjs", String(PORT), ...process.argv.slice(2)], { stdio: ["ignore", "ignore", "inherit"] });
const beenden = () => {
  if (server.exitCode !== null) return;
  if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(server.pid), "/T", "/F"], { stdio: "ignore" });
  else server.kill("SIGTERM");
};

const median = (werte) => [...werte].sort((a, b) => a - b)[Math.floor(werte.length / 2)];
const sek = (ms) => `${(ms / 1000).toFixed(1).replace(".", ",")} s`;
const ordner = mkdtempSync(path.join(tmpdir(), "lighthouse-"));

async function lighthouse(url, name, programm, flags) {
  const laeufe = [];
  for (let i = 0; i < LAEUFE; i++) {
    const datei = path.join(ordner, `${name.replace(/\s/g, "-")}-${i}.json`);
    const args = ["-y", "lighthouse@12", url, "--only-categories=performance,accessibility", "--form-factor=mobile", "--output=json", `--output-path=${datei}`, "--quiet"];
    if (flags) args.push(`--chrome-flags=${flags}`);
    // npx ist unter Windows eine .cmd-Datei und braucht die Shell; alle Argumente sind fest und ohne Leerzeichen
    const lauf = spawnSync(process.platform === "win32" ? "npx.cmd" : "npx", args, { stdio: "inherit", shell: process.platform === "win32", env: { ...process.env, CHROME_PATH: programm } });
    if (lauf.status !== 0) throw new Error("Lighthouse ist fehlgeschlagen.");
    const r = JSON.parse(readFileSync(datei, "utf8"));
    laeufe.push({
      performance: Math.round(r.categories.performance.score * 100),
      accessibility: Math.round(r.categories.accessibility.score * 100),
      fcp: r.audits["first-contentful-paint"].numericValue,
      lcp: r.audits["largest-contentful-paint"].numericValue,
      tti: r.audits.interactive.numericValue,
      tbt: r.audits["total-blocking-time"].numericValue,
      cls: r.audits["cumulative-layout-shift"].numericValue,
    });
  }
  return Object.fromEntries(Object.keys(laeufe[0]).map((k) => [k, median(laeufe.map((e) => e[k]))]));
}

async function bedienbar(url, optionen, mbit, rtt) {
  const browser = await chromium.launch(optionen);
  const werte = [];
  try {
    for (let i = 0; i < LAEUFE; i++) {
      const ctx = await browser.newContext({ viewport: { width: 412, height: 823 }, isMobile: true, hasTouch: true });
      const seite = await ctx.newPage();
      const cdp = await ctx.newCDPSession(seite);
      await cdp.send("Network.enable");
      await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: rtt, downloadThroughput: (mbit * 1e6) / 8, uploadThroughput: 0.75e6 / 8 });
      await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
      // Bedienbar, sobald React den ersten „eins mehr“-Knopf übernommen hat (Ereignis-Handler hängen dran)
      await seite.addInitScript(() => {
        const pruefen = () => {
          const knopf = document.querySelector('button[aria-label*="eins mehr"]');
          if (knopf && Object.keys(knopf).some((k) => k.startsWith("__reactProps"))) window.__bedienbar = performance.now();
          else requestAnimationFrame(pruefen);
        };
        requestAnimationFrame(pruefen);
      });
      await seite.goto(url, { waitUntil: "load" });
      await seite.waitForFunction(() => window.__bedienbar, null, { timeout: 30_000 });
      werte.push(await seite.evaluate(() => window.__bedienbar));
      await ctx.close();
    }
  } finally {
    await browser.close();
  }
  return median(werte);
}

let ok = false;
try {
  for (let i = 0; ; i++) {
    try {
      if ((await fetch(`${basis}/robots.txt`)).ok) break;
    } catch {}
    if (i > 600) throw new Error("Server startet nicht.");
    await new Promise((r) => setTimeout(r, 1000));
  }
  const res = await fetch(`${basis}/api/aktionen`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      gruppenname: "TSV Ladezeit",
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
    }),
  });
  const { code } = await res.json();
  const url = `${basis}/s/${code}`;

  const ergebnis = [];
  for (const [name, optionen, programm, flags] of BROWSER) {
    const lh = await lighthouse(url, name, programm, flags);
    const zeiten = [];
    for (const [netz, mbit, rtt] of NETZE) zeiten.push([netz, await bedienbar(url, optionen, mbit, rtt)]);
    ergebnis.push({ name, lh, zeiten });
  }

  console.log(`\nSammel-Link /s/CODE, mobil (Median aus ${LAEUFE} Läufen)`);
  for (const { name, lh, zeiten } of ergebnis) {
    console.log(`\n${name}`);
    console.log(`  Lighthouse 12: Performance ${lh.performance} · Barrierefreiheit ${lh.accessibility}`);
    console.log(`    FCP ${sek(lh.fcp)} · LCP ${sek(lh.lcp)} · TTI ${sek(lh.tti)} · TBT ${Math.round(lh.tbt)} ms · CLS ${lh.cls.toFixed(3)}`);
    console.log(`  Bedienbar (4× CPU): ${zeiten.map(([netz, ms]) => `${netz} ${sek(ms)}`).join(" · ")}`);
  }
  // Prüfwert (siehe README „Ladezeit“): Lighthouse in der Headless Shell ≥ 90 und bei 4G unter 2 Sekunden bedienbar.
  // Slow 4G und der volle Chromium werden nur berichtet – lokal ohne HTTP/2 und CDN fallen sie schlechter aus.
  const [haupt] = ergebnis;
  const bei4G = haupt.zeiten.find(([netz]) => netz === "4G")[1];
  ok = haupt.lh.performance >= ZIEL.performance && haupt.lh.accessibility >= ZIEL.accessibility && bei4G < ZIEL.bedienbarMs;
  console.log(ok ? "\nZiel erreicht." : "\nZiel nicht erreicht (Performance/Barrierefreiheit ≥ 90, bei 4G unter 2 s bedienbar).");
} catch (e) {
  console.error(e);
} finally {
  beenden();
  rmSync(ordner, { recursive: true, force: true });
  for (const datei of postausgang()) if (!mailsVorher.has(datei)) rmSync(`postausgang/${datei}`, { force: true });
}
process.exit(ok ? 0 : 1);
