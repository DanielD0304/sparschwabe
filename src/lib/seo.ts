import type { Metadata } from "next";
import { BRAND, CLAIM } from "./brand";
import { anteilText } from "./vorlagen";

export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");

// Solange die Firma nicht existiert, bleibt die Seite für Suchmaschinen gesperrt.
// Zum Livegang NEXT_PUBLIC_INDEXIERUNG=true setzen – alles andere (Sitemap, Metadaten, strukturierte Daten) ist vorbereitet.
// Staging (UMGEBUNG=staging, Paket 16) ist nie indexierbar, auch wenn die Variable gesetzt ist.
export const INDEXIERUNG = process.env.NEXT_PUBLIC_INDEXIERUNG === "true" && process.env.UMGEBUNG?.trim().toLowerCase() !== "staging";

export const STANDARD_BESCHREIBUNG =
  `Spendenaktion ohne Risiko für Vereine, Schulklassen und Abijahrgänge: Bestellungen sammeln, ${anteilText()} pro Artikel behalten, wir liefern genau das Bestellte – keine Restware. Mit persönlichen Bestell-Links für Verwandte per WhatsApp.`;

// Einheitliche Seiten-Metadaten: Titel, Beschreibung, Canonical-URL und Social-Vorschau.
export function seite(titel: string, beschreibung: string, pfad: string, extra: Metadata = {}): Metadata {
  return {
    title: titel,
    description: beschreibung,
    alternates: { canonical: pfad },
    openGraph: { title: `${titel} · ${BRAND}`, description: beschreibung, url: pfad, siteName: BRAND, locale: "de_DE", type: "website" },
    twitter: { card: "summary_large_image", title: `${titel} · ${BRAND}`, description: beschreibung },
    ...extra,
  };
}

export const NICHT_INDEXIEREN: Metadata["robots"] = { index: false, follow: false };

export const STARTSEITE_TITEL = `${BRAND} – ${CLAIM}`;
