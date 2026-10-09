import type { Metadata } from "next";
import { Card, Container, Seitenkopf } from "@/components/ui/misc";
import { BRAND, PROTOTYP } from "@/lib/brand";
import { seite } from "@/lib/seo";

export const metadata: Metadata = seite("Über uns", "Warum wir Vereinen und Schulklassen helfen, Geld für ihre Projekte zu sammeln – ohne Risiko und ohne Kuchenbasar.", "/ueber-uns");

export default function UeberUns() {
  return (
    <>
      <Seitenkopf eyebrow="Über uns" titel="Warum wir das machen" />
      <Container className="max-w-3xl py-12">
        <div className="space-y-5 text-[17px] leading-relaxed">
          <p>
            Wir kennen das aus eigener Erfahrung: Der Verein braucht neue Trikots, die Klasse will auf Fahrt, der Abiball wird
            teurer als gedacht. Also wird gebacken, Waffeln verkauft, Flohmarkt organisiert – viel Arbeit für wenig Geld.
          </p>
          <p>
            {BRAND} macht es anders: Ihr verkauft Produkte, die man gern verschenkt, und behaltet einen festen, fairen Anteil. Ohne
            Vorkasse, ohne Risiko – und mit einem Sammel-Link, über den auch die Verwandtschaft in Hamburg oder München mitmachen kann.
          </p>
        </div>
        {PROTOTYP && (
          <Card className="mt-10 border-dashed bg-warning-soft">
            <p className="font-bold">Platzhalter</p>
            <p className="mt-1 text-[15px]">
              Hier würden Team, Gründungsgeschichte und Kontaktpersonen stehen. {BRAND} ist ein Arbeitstitel, die Firma existiert noch nicht.
            </p>
          </Card>
        )}
      </Container>
    </>
  );
}
