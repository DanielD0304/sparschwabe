// Fehlerberichte (Paket 16) an einen Sentry-kompatiblen Dienst mit EU-Hosting (Sentry EU: *.ingest.de.sentry.io,
// oder selbst gehostet, z. B. GlitchTip). Ohne SDK: ein Bericht ist ein einzelner HTTP-POST („Envelope“).
// Gesendet werden nur Fehlertyp, bereinigte Meldung, bereinigter Stack, Umgebung, Version, Quelle, Route und
// Anfrage-ID – keine Anfragedaten, keine Kopfzeilen, keine IP, keine Nutzer- oder Bestellerdaten.
// FEHLER_DSN leer oder FEHLERBERICHTE=aus → nichts wird gesendet.
import { randomUUID } from "node:crypto";
import { bereinigen, pfadBereinigen } from "@/lib/bereinigen";
import { umgebung, versionText } from "@/lib/umgebung";
import { aktuelleAnfrageId, fehlerInfo, log } from "./log";

export type FehlerQuelle = "server" | "client" | "render" | "mail" | "cron" | "test";

type Ziel = { url: string; schluessel: string; host: string };

export function fehlerdienst(env: Record<string, string | undefined> = process.env): Ziel | null {
  const dsn = (env.FEHLER_DSN ?? "").trim();
  if (!dsn || (env.FEHLERBERICHTE ?? "").trim().toLowerCase() === "aus") return null;
  try {
    const u = new URL(dsn);
    const teile = u.pathname.split("/").filter(Boolean);
    const projekt = teile.pop();
    if (!u.username || !projekt) return null;
    const praefix = teile.length ? `/${teile.join("/")}` : "";
    return { url: `${u.protocol}//${u.host}${praefix}/api/${projekt}/envelope/`, schluessel: u.username, host: u.hostname };
  } catch {
    return null;
  }
}

export const fehlerberichteAktiv = () => fehlerdienst() !== null;

type Rahmen = { function?: string; filename?: string; lineno?: number; colno?: number; in_app?: boolean };

// V8 („at fn (datei:12:3)“) und Firefox/Safari („fn@datei:12:3“). Sentry erwartet die älteste Stelle zuerst.
export function stackRahmen(stack: string | undefined): Rahmen[] {
  if (!stack) return [];
  const rahmen: Rahmen[] = [];
  for (const zeile of stack.split("\n").slice(0, 50)) {
    const m = zeile.match(/^\s*at (?:(.+?) \()?(.+?):(\d+):(\d+)\)?\s*$/) ?? zeile.match(/^\s*(.*?)@(.+?):(\d+):(\d+)\s*$/);
    if (!m) continue;
    const datei = pfadOhneAbfrage(m[2]);
    rahmen.push({
      function: m[1] ? bereinigen(m[1], 200) : undefined,
      filename: datei,
      lineno: Number(m[3]),
      colno: Number(m[4]),
      in_app: !datei.includes("node_modules") && !datei.startsWith("node:"),
    });
  }
  return rahmen.reverse();
}

const pfadOhneAbfrage = (datei: string) => bereinigen(datei.split(/[?#]/)[0], 300);

export type FehlerDaten = { typ: string; meldung: string; stack?: string; code?: string };

export function fehlerDaten(e: unknown): FehlerDaten {
  const info = fehlerInfo(e);
  return { ...info, stack: e instanceof Error ? e.stack : undefined };
}

// Baut das Ereignis (ohne Versand) – getrennt, damit Tests den Inhalt prüfen können.
export function fehlerEreignis(f: FehlerDaten, kontext: { quelle: FehlerQuelle; route?: string; anfrageId?: string | null }) {
  const anfrageId = kontext.anfrageId ?? aktuelleAnfrageId();
  return {
    event_id: randomUUID().replace(/-/g, ""),
    timestamp: Date.now() / 1000,
    platform: kontext.quelle === "client" ? "javascript" : "node",
    level: "error",
    logger: kontext.quelle,
    environment: umgebung(),
    release: versionText(),
    tags: {
      quelle: kontext.quelle,
      ...(kontext.route ? { route: pfadBereinigen(kontext.route) } : {}),
      ...(anfrageId ? { anfrage_id: anfrageId } : {}),
      ...(f.code ? { code: bereinigen(f.code, 20) } : {}),
    },
    exception: {
      values: [{ type: bereinigen(f.typ, 100) || "Error", value: bereinigen(f.meldung, 1000), stacktrace: { frames: stackRahmen(f.stack) } }],
    },
  };
}

// Meldet einen Fehler. Wirft nie und wartet höchstens 3 Sekunden (Serverless: vor der Antwort abwarten).
export async function meldeFehler(e: unknown | FehlerDaten, kontext: { quelle: FehlerQuelle; route?: string; anfrageId?: string | null }): Promise<boolean> {
  const ziel = fehlerdienst();
  if (!ziel) return false;
  try {
    const daten = istFehlerDaten(e) ? e : fehlerDaten(e);
    const ereignis = fehlerEreignis(daten, kontext);
    const envelope = [JSON.stringify({ event_id: ereignis.event_id, sent_at: new Date().toISOString() }), JSON.stringify({ type: "event" }), JSON.stringify(ereignis)].join("\n");
    const res = await fetch(ziel.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-sentry-envelope",
        "X-Sentry-Auth": `Sentry sentry_version=7, sentry_key=${ziel.schluessel}, sentry_client=sparschwabe/${versionText()}`,
      },
      body: envelope,
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) log("warn", "fehlerbericht_abgelehnt", { status: res.status });
    return res.ok;
  } catch (fehler) {
    log("warn", "fehlerbericht_fehlgeschlagen", { fehler: fehlerInfo(fehler) });
    return false;
  }
}

const istFehlerDaten = (e: unknown): e is FehlerDaten =>
  !!e && typeof e === "object" && !(e instanceof Error) && typeof (e as FehlerDaten).typ === "string" && typeof (e as FehlerDaten).meldung === "string";
