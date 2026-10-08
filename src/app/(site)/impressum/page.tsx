import type { Metadata } from "next";
import { Platzhalterseite } from "@/components/Platzhalterseite";
import { NICHT_INDEXIEREN, seite } from "@/lib/seo";

export const metadata: Metadata = seite("Impressum", "Impressum", "/impressum", { robots: NICHT_INDEXIEREN });

export default function Impressum() {
  return (
    <Platzhalterseite
      titel="Impressum"
      abschnitte={[
        "Name und Anschrift des Unternehmens, Rechtsform",
        "Vertretungsberechtigte Personen",
        "Kontakt (E-Mail, Telefon)",
        "Registereintrag und Umsatzsteuer-ID",
        "Verantwortliche Person für Inhalte",
      ]}
    />
  );
}
