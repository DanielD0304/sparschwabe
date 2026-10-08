import type { Metadata } from "next";
import { Platzhalterseite } from "@/components/Platzhalterseite";
import { NICHT_INDEXIEREN, seite } from "@/lib/seo";

export const metadata: Metadata = seite("Datenschutz", "Datenschutzerklärung", "/datenschutz", { robots: NICHT_INDEXIEREN });

export default function Datenschutz() {
  return (
    <Platzhalterseite
      titel="Datenschutzerklärung"
      abschnitte={[
        "Verantwortliche Stelle und Datenschutzkontakt",
        "Welche Daten bei Aktion, Bestellung und Kontaktformular verarbeitet werden",
        "Besonderheiten bei minderjährigen Teilnehmenden",
        "Bestellbenachrichtigung per E-Mail an das Team (Name und E-Mail der Bestellenden) und eingesetzter Mail-Dienstleister",
        "Speicherdauer, Auftragsverarbeiter, Rechte der Betroffenen",
        "Speicherung von Aktionen, Teilnehmenden (Namen) und Bestellungen in der Datenbank beim Hoster; Bestellbenachrichtigung per E-Mail an das Team",
      ]}
    />
  );
}
