// Was fehlt noch bis zum Livegang? Listet alle „[Platzhalter …]“ in den Rechtstexten und prüft – wenn eine Env-Datei
// angegeben ist – die Produktions-Einstellungen (Schalter, Domain, Mail, Rechnung). Werte werden nie ausgegeben.
//
//   npm run pruefe:livegang                                              nur Rechtstexte
//   npm run pruefe:livegang -- /opt/sparschwabe-produktion/.env.production   zusätzlich die Umgebungsvariablen
//
// Ende mit Code 1, solange etwas offen ist. Ergänzt die Checkliste in docs/betrieb.md, Abschnitt 7.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const RECHT = "src/content/recht";
const PLATZHALTER = /\[Platzhalter[^\]]*\]/g;
const BEISPIEL = /eure-domain\.de|Musterstra(ß|ss)e|langer-zufaelliger-wert/i;

const offen = [];
const hinweise = [];

// ---------- Rechtstexte ----------
for (const datei of readdirSync(RECHT).filter((d) => d.endsWith(".md")).sort()) {
  readFileSync(join(RECHT, datei), "utf8")
    .split(/\r?\n/)
    .forEach((zeile, i) => {
      for (const m of zeile.matchAll(PLATZHALTER)) offen.push(`${RECHT}/${datei}:${i + 1}  ${m[0]}`);
    });
}

// ---------- Umgebungsvariablen ----------
function envLesen(pfad) {
  const env = {};
  for (const roh of readFileSync(pfad, "utf8").split(/\r?\n/)) {
    const m = roh.match(/^\s*(?:export\s+)?([A-Z0-9_]+)\s*=\s*(.*)$/);
    if (!m) continue;
    let wert = m[2].trim();
    if (/^["']/.test(wert)) wert = wert.slice(1, wert.indexOf(wert[0], 1) > 0 ? wert.indexOf(wert[0], 1) : undefined);
    else wert = wert.replace(/(^|\s+)#.*$/, "");
    env[m[1]] = wert.trim();
  }
  return env;
}

const envPfad = process.argv[2];
if (envPfad) {
  const env = envLesen(envPfad);
  const wert = (k) => env[k] ?? "";
  const pruefe = (ok, text) => ok || offen.push(`${envPfad}: ${text}`);
  const echt = (k) => !!wert(k) && !BEISPIEL.test(wert(k));

  pruefe(wert("UMGEBUNG") === "produktion", "UMGEBUNG=produktion setzen");
  pruefe(!wert("STAGING_MAIL_AN"), "STAGING_MAIL_AN muss in der Produktion leer sein");
  pruefe(wert("NEXT_PUBLIC_PROTOTYP") === "false", "NEXT_PUBLIC_PROTOTYP=false setzen (sonst Prototyp-Band und Demo-Bestellung)");
  pruefe(wert("DEMO_DATEN") !== "true", "DEMO_DATEN darf nicht true sein");
  pruefe(wert("NEXT_PUBLIC_INDEXIERUNG") === "true", "NEXT_PUBLIC_INDEXIERUNG=true setzen (erst wenn die Rechtstexte fertig sind)");
  pruefe(echt("NEXT_PUBLIC_SITE_URL") && /^https:\/\/[^/]+[^/]$/.test(wert("NEXT_PUBLIC_SITE_URL")), "NEXT_PUBLIC_SITE_URL: echte Domain mit https://, ohne / am Ende");
  pruefe(!!wert("SMTP_HOST"), "SMTP_HOST fehlt (ohne SMTP werden keine Mails verschickt)");
  pruefe(echt("MAIL_ABSENDER"), "MAIL_ABSENDER: Absender mit eigener Domain eintragen");
  pruefe(echt("BESTELL_MAIL_AN"), "BESTELL_MAIL_AN: Postfach des Teams eintragen");
  pruefe(echt("CRON_SECRET") && wert("CRON_SECRET").length >= 32, "CRON_SECRET: zufälliger Wert mit mindestens 32 Zeichen");
  pruefe(echt("RECHNUNG_ABSENDER_NAME"), "RECHNUNG_ABSENDER_NAME: Firmenname wie im Impressum");
  pruefe(echt("RECHNUNG_ABSENDER_ANSCHRIFT") && wert("RECHNUNG_ABSENDER_ANSCHRIFT").split(",").length >= 2, "RECHNUNG_ABSENDER_ANSCHRIFT: „Straße Nr, PLZ Ort“");
  pruefe(echt("RECHNUNG_ABSENDER_EMAIL"), "RECHNUNG_ABSENDER_EMAIL: echte Adresse eintragen");
  // Bezahlt wird bar – eine IBAN ist keine Pflicht. Ohne Steuernummer läuft die Website, nur Rechnungen lassen sich nicht stellen.
  if (!wert("RECHNUNG_STEUERNUMMER") && !wert("RECHNUNG_UST_ID")) hinweise.push("RECHNUNG_STEUERNUMMER fehlt – ohne sie lässt sich im internen Bereich keine Rechnung stellen");
  pruefe(["true", "false"].includes(wert("RECHNUNG_KLEINUNTERNEHMER")), "RECHNUNG_KLEINUNTERNEHMER bewusst auf true oder false setzen");
  if (!wert("FEHLER_DSN")) hinweise.push("FEHLER_DSN ist leer – Fehlerberichte sind aus (empfohlen: Dienst in der EU, dann auch in der Datenschutzerklärung nennen)");
} else {
  hinweise.push("Umgebungsvariablen nicht geprüft. Auf dem Server: npm run pruefe:livegang -- /opt/sparschwabe-produktion/.env.production");
}

if (offen.length) {
  console.log(`Noch offen bis zum Livegang (${offen.length}):\n`);
  for (const o of offen) console.log(`  ✗ ${o}`);
} else {
  console.log("✓ Nichts mehr offen.");
}
for (const h of hinweise) console.log(`\nHinweis: ${h}`);
process.exit(offen.length ? 1 : 0);
