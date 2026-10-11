// Strukturiertes Logging (Paket 16): eine JSON-Zeile je Ereignis, mit Anfrage-ID, Umgebung und Version.
// Niemals personenbezogene Daten übergeben (Namen, E-Mail-Adressen, Adressen, Schlüssel) – nur Codes, IDs, Anzahlen.
// Fehlertexte laufen über fehlerInfo(), das sie bereinigt.
import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
import { bereinigen } from "@/lib/bereinigen";
import { umgebung, versionText } from "@/lib/umgebung";

type Anfrage = { anfrageId: string };
const anfragen = new AsyncLocalStorage<Anfrage>();

export const neueAnfrageId = () => randomUUID().replace(/-/g, "").slice(0, 16);

// Führt fn mit einer Anfrage-ID aus; log() und Fehlerberichte hängen sie automatisch an.
export function mitAnfrage<T>(anfrageId: string, fn: () => T): T {
  return anfragen.run({ anfrageId }, fn);
}

export const aktuelleAnfrageId = () => anfragen.getStore()?.anfrageId ?? null;

export type LogStufe = "info" | "warn" | "fehler";
export type LogFelder = Record<string, string | number | boolean | null | undefined | Record<string, unknown>>;

export function log(stufe: LogStufe, ereignis: string, felder: LogFelder = {}) {
  const zeile = JSON.stringify({
    zeit: new Date().toISOString(),
    stufe,
    ereignis,
    anfrageId: aktuelleAnfrageId() ?? undefined,
    umgebung: umgebung(),
    version: versionText(),
    ...felder,
  });
  if (stufe === "fehler") console.error(zeile);
  else if (stufe === "warn") console.warn(zeile);
  else console.info(zeile);
}

// Typ, bereinigte Meldung und Code eines Fehlers – für Logs, ohne Stack (der geht nur an den Fehlerdienst).
export function fehlerInfo(e: unknown): { typ: string; meldung: string; code?: string } {
  const f = e instanceof Error ? e : new Error(typeof e === "string" ? e : "Unbekannter Fehler");
  const code = (f as { code?: unknown }).code;
  return { typ: f.name, meldung: bereinigen(f.message, 500), ...(typeof code === "string" && code.length <= 20 ? { code } : {}) };
}
