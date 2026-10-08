import type { Metadata } from "next";
import { GewinnRechner } from "@/components/GewinnRechner";
import { Container, Seitenkopf } from "@/components/ui/misc";
import { seite } from "@/lib/seo";

export const metadata: Metadata = seite(
  "Gewinnrechner: Wie viel bringt eure Spendenaktion?",
  "Gruppengröße und Verkäufe einstellen und sofort sehen, wie viel Geld für Klassenfahrt, Abiball oder Trikots zusammenkommt – mit offengelegtem Rechenweg.",
  "/rechner",
);

export default function RechnerPage() {
  return (
    <>
      <Seitenkopf
        eyebrow="Gewinnrechner"
        titel="Wie viel bringt das für euch?"
        intro="Stellt eure Gruppengröße ein, schätzt die Verkäufe pro Person und wählt Produkte aus. Jeder Rechenschritt steht darunter, ohne versteckte Rundung."
      />
      <Container className="py-10 sm:py-14">
        <GewinnRechner />
      </Container>
    </>
  );
}
