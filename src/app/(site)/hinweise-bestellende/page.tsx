import type { Metadata } from "next";
import { Platzhalterseite } from "@/components/Platzhalterseite";
import { NICHT_INDEXIEREN, seite } from "@/lib/seo";

export const metadata: Metadata = seite("Hinweise für Bestellende", "Hinweise für Bestellende", "/hinweise-bestellende", { robots: NICHT_INDEXIEREN });

// Wird vom Bestell-Button auf dem Sammel-Link verlinkt. Den Text liefert Paket 08 (Rechtsseiten).
export default function HinweiseBestellende() {
  return (
    <Platzhalterseite
      titel="Hinweise für Bestellende"
      abschnitte={[
        "Bei wem du bestellst: die Gruppe sammelt, Sparschwabe liefert gesammelt an die Kontaktperson",
        "Vorbestellung: verbindlich ab Bestätigung per E-Mail, ändern und stornieren bis Bestellschluss",
        "Bezahlung bei der Übergabe, nicht online",
        "Übergabe der Ware durch jemanden aus der Gruppe",
        "Widerruf, Gewährleistung und Ansprechpartner bei Problemen",
      ]}
    />
  );
}
