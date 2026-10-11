// Entfernt personenbezogene Daten und Schlüssel aus Fehlertexten, Stacks und Pfaden, bevor sie in Logs oder an den
// Fehlerdienst gehen (Paket 16). Lieber zu viel als zu wenig: Fehlertexte sollen den Ort zeigen, nicht die Daten.
// Läuft im Browser (Client-Fehler) und auf dem Server.

const ERSETZUNGEN: [RegExp, string][] = [
  // Datenbankfehler mit Werten: drizzle („params: …“), Postgres („Failing row contains (…)“, „Key (email)=(…)“)
  [/params:[\s\S]*/gi, "params: [entfernt]"],
  [/Failing row contains[\s\S]*/gi, "Failing row contains [entfernt]"],
  [/\)=\([\s\S]*?\)(?=\s+(?:already|is)\b|\.?\s*$)/g, ")=([entfernt])"],
  // Abfrageteil von Adressen (Verwaltungslinks ?k=…, persönliche Links ?t=…, Anmeldelinks ?t=…)
  [/\?[^\s"'<>)]*/g, "?[entfernt]"],
  [/[^\s@"'<>(),;:]+@[^\s@"'<>(),;:]+\.[a-z]{2,}/gi, "[E-Mail]"],
  [/\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){3,7}(?: ?[A-Z0-9]{1,3})?\b/g, "[IBAN]"],
  // Telefonnummern und andere lange Ziffernfolgen (Zeilennummern im Stack sind kürzer)
  [/\+?\d[\d \-/]{7,}\d/g, "[Nummer]"],
  // Zufällige Schlüssel (base64url, hex): mindestens 20 Zeichen mit Ziffer und Buchstabe (Bezeichner wie
  // „verfalleneBestellungenLoeschen“ bleiben lesbar)
  [/(?<![\w-])(?=[\w-]*\d)(?=[\w-]*[A-Za-z])[\w-]{20,}(?![\w-])/g, "[Schlüssel]"],
];

export function bereinigen(text: unknown, max = 2000): string {
  let t = typeof text === "string" ? text : text == null ? "" : String(text);
  for (const [muster, ersatz] of ERSETZUNGEN) t = t.replace(muster, ersatz);
  return t.length > max ? `${t.slice(0, max)} …` : t;
}

// Pfad einer Seite ohne Abfrage und ohne Schlüssel-Segmente (z. B. /bestellung/<Schlüssel> → /bestellung/[schluessel]).
export function pfadBereinigen(pfad: unknown): string {
  const p = (typeof pfad === "string" ? pfad : "").split(/[?#]/)[0].slice(0, 300);
  return (
    p
      .split("/")
      .map((s) => (s.length >= 16 || /\d{6,}/.test(s) ? "[schluessel]" : s.replace(/[^\w.[\]-]/g, "")))
      .join("/") || "/"
  );
}
