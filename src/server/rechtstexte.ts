// Lädt die Rechtstexte aus src/content/recht/*.md (beim Build, die Seiten sind statisch).
// Platzhalter wie {{LOESCHFRIST_TAGE}} werden durch die aktuellen Werte ersetzt – nach Änderung der Umgebungsvariable neu deployen.
import { readFileSync } from "node:fs";
import path from "node:path";
import { rechtstextLesen, type Rechtstext } from "@/lib/markdown";
import { AKTION_DAUER_TAGE, AUSZAHLUNG_TAGE, BESTAETIGUNG_STUNDEN, BRAND } from "@/lib/brand";
import { SITE_URL } from "@/lib/seo";
import { loeschfristTage } from "./loeschen";

export const RECHTSTEXTE = ["impressum", "datenschutz", "nutzungsbedingungen", "hinweise-bestellende"] as const;
export type RechtstextName = (typeof RECHTSTEXTE)[number];

export const rechtstextWerte = () => ({
  BRAND,
  SITE_URL,
  AKTION_DAUER_TAGE,
  AUSZAHLUNG_TAGE,
  BESTAETIGUNG_STUNDEN,
  LOESCHFRIST_TAGE: loeschfristTage(),
});

export function ladeRechtstext(name: RechtstextName): Rechtstext {
  const datei = path.join(process.cwd(), "src", "content", "recht", `${name}.md`);
  return rechtstextLesen(readFileSync(datei, "utf8"), rechtstextWerte());
}
