import { ArrowRight, Banknote, ClipboardList, HandCoins, PackageCheck, ShoppingBag } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, Container, Seitenkopf } from "@/components/ui/misc";
import { AKTION_DAUER_TAGE, AUSZAHLUNG_TAGE, LIEFERZEIT_TAGE } from "@/lib/brand";
import { seite } from "@/lib/seo";
import { anteilText } from "@/lib/vorlagen";

export const metadata: Metadata = seite(
  "So funktioniert die Spendenaktion",
  "Aktion anlegen, drei Wochen Bestellungen sammeln, Lieferung pro Person vorsortiert, verteilen und abrechnen. Keine Ware vorab, keine Restware. Alle Schritte erklärt.",
  "/so-funktioniert-es",
);

const ZEITSTRAHL = [
  {
    icon: ClipboardList,
    wann: "Tag 0 · 5 Minuten",
    titel: "Aktion anlegen",
    text: "Gruppe und Ziel eintragen – fertig. Alle Produkte sind automatisch dabei. Ihr bekommt sofort euer Dashboard und euren Gruppen-Link, über den sich jede:r den eigenen Bestell-Link holt.",
    tipp: "Legt die Aktion vor einem Elternabend oder Training an – dann könnt ihr den Ablauf direkt erklären.",
  },
  {
    icon: ShoppingBag,
    wann: `${AKTION_DAUER_TAGE / 7} Wochen`,
    titel: "Bestellungen sammeln",
    text: "An der Haustür, bei Verwandten, im Büro der Eltern: Bestellungen aufnehmen und im Dashboard eintragen. Wer weiter weg wohnt, bestellt selbst über den persönlichen Bestell-Link. Ware gibt es in dieser Phase noch keine.",
    tipp: "Die persönlichen Links am ersten Wochenende in alle Familiengruppen schicken – da passiert das meiste.",
  },
  {
    icon: PackageCheck,
    wann: `nach Bestellschluss · ca. ${LIEFERZEIT_TAGE} Tage`,
    titel: "Wir packen und liefern",
    text: "Wir packen genau die bestellte Ware – eine beschriftete Tüte pro Person, inklusive der Online-Bestellungen – und schicken alles in einer Lieferung an eure Kontaktperson.",
    tipp: "Verteilt die Tüten beim nächsten Training oder in der Klasse – jede:r weiß sofort, was wohin gehört.",
  },
  {
    icon: HandCoins,
    wann: "Übergabe",
    titel: "Verteilen und kassieren",
    text: "Jede:r bringt die Ware zu den eigenen Kund:innen und kassiert bar bei der Übergabe. Es gibt keine Online-Zahlung und keine Restware, die zurück muss.",
    tipp: "Ein Foto der Packliste in die Gruppe schicken – dann fragt niemand mehr, wer was bekommt.",
  },
  {
    icon: Banknote,
    wann: `innerhalb von ${AUSZAHLUNG_TAGE} Tagen`,
    titel: "Abrechnen",
    text: `${anteilText()} pro Artikel behaltet ihr direkt. Nach der Lieferung bekommt eure Kontaktperson unsere Rechnung über den Rest und zahlt sie bar oder per Überweisung – es gibt keine Online-Zahlung. Geld-Belohnungen vom Kampagnenweg ziehen wir direkt von der Rechnung ab.`,
    tipp: "Die Abrechnung steht fertig im Dashboard – inklusive CSV für die Kassenprüfung.",
  },
];

export default function SoFunktioniertEs() {
  return (
    <>
      <Seitenkopf
        eyebrow="So funktioniert’s"
        titel="Von der Idee bis zum Geld auf dem Konto"
        intro="Fünf Schritte, rund fünf Wochen. Ihr tragt kein Risiko: Ihr bekommt nur Ware, die schon verkauft ist."
      />
      <Container className="py-12 sm:py-16">
        <ol className="relative mx-auto max-w-3xl">
          <div aria-hidden className="absolute bottom-6 left-6 top-6 w-0.5 bg-line sm:left-8" />
          {ZEITSTRAHL.map((s, i) => (
            <li key={s.titel} className="relative flex gap-4 pb-10 last:pb-0 sm:gap-6">
              <div className="relative z-10 grid size-12 shrink-0 place-items-center rounded-full bg-primary text-white shadow-md sm:size-16">
                <s.icon className="size-6 sm:size-7" aria-hidden />
              </div>
              <div className="flex-1 pt-1">
                <p className="text-sm font-bold uppercase tracking-wider text-primary">
                  Schritt {i + 1} · {s.wann}
                </p>
                <h2 className="mt-1 text-2xl font-bold">{s.titel}</h2>
                <p className="mt-2 text-lesen text-ink-muted">{s.text}</p>
                <p className="mt-3 rounded-feld bg-sand/70 p-3 text-fliess"><strong>Tipp:</strong> {s.tipp}</p>
              </div>
            </li>
          ))}
        </ol>

        <Card className="mx-auto mt-14 max-w-3xl bg-ink text-center text-white">
          <h2 className="text-2xl font-bold">Wie viel bringt das für euch?</h2>
          <p className="mt-2 text-white/80">Rechnet es in 30 Sekunden durch – oder legt direkt los.</p>
          <div className="mt-5 flex flex-col justify-center gap-3 sm:flex-row">
            <Button asChild size="lg"><Link href="/aktion-starten">Aktion starten <ArrowRight /></Link></Button>
            <Button asChild size="lg" variant="secondary"><Link href="/rechner">Zum Gewinnrechner</Link></Button>
          </div>
        </Card>
      </Container>
    </>
  );
}
