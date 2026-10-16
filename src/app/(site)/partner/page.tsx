import type { Metadata } from "next";
import { Card, Container, Seitenkopf } from "@/components/ui/misc";
import { BRAND } from "@/lib/brand";
import { seite } from "@/lib/seo";
import { PartnerFormular } from "./PartnerFormular";

export const metadata: Metadata = seite(
  "Für Hersteller & Partner",
  `Ihr stellt Produkte her oder habt ein Angebot für Vereine und Abijahrgänge? So werdet ihr Partner von ${BRAND}.`,
  "/partner",
);

// Kontaktstelle für Unternehmen: Produkte fürs Sortiment und Belohnungen für den Kampagnenweg. Anfragen landen unter
// /admin/anfragen (Art „partner“). Bewusst nur im Footer verlinkt – die Hauptzielgruppe bleiben die Gruppen.
export default function PartnerSeite() {
  return (
    <>
      <Seitenkopf
        eyebrow="Für Hersteller & Partner"
        titel="Euer Produkt bei Vereinen und Abijahrgängen"
        intro="Gruppen verkaufen unser Sortiment im Bekanntenkreis vor. Wir suchen dafür wenige, gute Produkte und Partner, die Gruppen etwas Besonderes bieten."
      />
      <Container className="max-w-3xl space-y-10 py-12">
        <div className="grid gap-4 sm:grid-cols-2">
          <Card>
            <h2 className="text-lg font-bold">Produkte für unser Sortiment</h2>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-fliess text-ink-muted">
              <li>Jede Aktion bietet immer alle Produkte – wir nehmen deshalb nur wenige auf.</li>
              <li>Gut zu verschenken, haltbar, sicher zu versenden, mit klarem Preis.</li>
              <li>Vollständige Pflichtangaben (Hersteller, Inhalt, bei Lebensmitteln Zutaten und Allergene, bei Kosmetik INCI).</li>
              <li>Wir kaufen nach Bestellschluss genau die bestellte Menge – keine Lagerware, keine Kommission.</li>
            </ul>
          </Card>
          <Card>
            <h2 className="text-lg font-bold">Belohnungen für Gruppen</h2>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-fliess text-ink-muted">
              <li>Rabatte oder Extras für Gruppen, die ein Ziel erreichen – z. B. Fotobox, DJ, Location, Deko.</li>
              <li>Ihr erreicht Abijahrgänge und Vereine genau dann, wenn sie planen.</li>
              <li>Abrechnung und Details klären wir persönlich, nicht über die Website.</li>
            </ul>
          </Card>
        </div>
        <p className="text-fliess text-ink-muted">
          Wir lesen jede Anfrage und melden uns, wenn euer Angebot zu uns passt. Bitte habt Verständnis, dass wir nicht jedes Produkt aufnehmen können.
        </p>
        <PartnerFormular />
      </Container>
    </>
  );
}
