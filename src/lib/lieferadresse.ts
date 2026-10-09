// Lieferadresse der Kontaktperson (Paket 11): gleiche Prüfung im Formular (Anlegen, Dashboard, intern) und auf dem Server.
import type { Lieferadresse } from "@/data/types";

export const LEERE_ADRESSE: Lieferadresse = { strasse: "", zusatz: "", plz: "", ort: "" };

const feld = (v: unknown, max: number) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "");

// Alles leer = keine Adresse (null). Teilweise ausgefüllt = Fehler mit verständlicher Meldung.
// „was“ steht in den Meldungen (auch für die Rechnungsanschrift, Paket 12).
export function lieferadressePruefen(roh: unknown, was = "Lieferadresse"): { adresse: Lieferadresse | null; fehler: string | null } {
  const r = roh && typeof roh === "object" ? (roh as Record<string, unknown>) : {};
  const a: Lieferadresse = { strasse: feld(r.strasse, 120), zusatz: feld(r.zusatz, 120), plz: feld(r.plz, 5), ort: feld(r.ort, 80) };
  if (!a.strasse && !a.zusatz && !a.plz && !a.ort) return { adresse: null, fehler: null };
  if (a.strasse.length < 3 || !/\d/.test(a.strasse)) return { adresse: null, fehler: "Bitte Straße und Hausnummer angeben." };
  if (!/^\d{5}$/.test(a.plz)) return { adresse: null, fehler: `Die Postleitzahl der ${was} hat fünf Ziffern.` };
  if (a.ort.length < 2) return { adresse: null, fehler: `Bitte den Ort der ${was} angeben.` };
  return { adresse: a, fehler: null };
}

// Zum Anzeigen und Drucken, ohne Empfängernamen (das ist immer die Kontaktperson).
export const adresseZeilen = (a: Lieferadresse): string[] => [a.strasse, ...(a.zusatz ? [a.zusatz] : []), `${a.plz} ${a.ort}`];

export const gleicheAdresse = (a: Lieferadresse | null | undefined, b: Lieferadresse | null | undefined) =>
  JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
