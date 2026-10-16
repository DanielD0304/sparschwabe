import type { Metadata } from "next";
import { Card, Container, Seitenkopf } from "@/components/ui/misc";
import { EMPFEHLUNG_MIN_ARTIKEL, EMPFEHLUNG_PRAEMIE } from "@/lib/brand";
import { seite } from "@/lib/seo";
import { euroGanz } from "@/lib/utils";
import { EmpfehlenFormular } from "./EmpfehlenFormular";

export const metadata: Metadata = seite(
  "Abijahrgänge empfehlen und Prämie bekommen",
  `Empfiehl uns einen Abschlussjahrgang: Für jede abgeschlossene Aktion über deinen Empfehlungscode bekommst du ${euroGanz(EMPFEHLUNG_PRAEMIE)} Prämie.`,
  "/empfehlen",
);

const SCHRITTE = [
  ["Code holen", "Trag dich unten mit Name und E-Mail ein. Du bekommst deinen Empfehlungscode und einen Link zum Weitergeben per Mail."],
  ["Weitergeben", "Schick den Link an die Kontaktperson eines Abijahrgangs – oder sie tippt deinen Code beim Anlegen der Aktion ein."],
  ["Prämie bekommen", `Ist die Aktion abgeschlossen (geliefert und bezahlt), bekommst du ${euroGanz(EMPFEHLUNG_PRAEMIE)}. Wir zahlen bar oder per Überweisung aus.`],
] as const;

// Empfehlungsprogramm (Werbeprämie): Erklärung, Anmeldung, Teilnahmebedingungen.
export default function EmpfehlenSeite() {
  return (
    <>
      <Seitenkopf
        eyebrow="Empfehlen"
        titel={`${euroGanz(EMPFEHLUNG_PRAEMIE)} für jeden Abijahrgang, den du uns bringst`}
        intro="Du kennst Abschlussjahrgänge, die Geld für Abiball oder Abschlussfahrt brauchen? Empfiehl uns weiter – für jede abgeschlossene Aktion gibt es eine Prämie."
      />
      <Container className="max-w-3xl space-y-10 py-12">
        <ol className="grid gap-4 sm:grid-cols-3">
          {SCHRITTE.map(([titel, text], i) => (
            <li key={titel}>
              <Card className="h-full">
                <p className="font-display text-3xl font-extrabold text-primary" aria-hidden>{i + 1}</p>
                <h2 className="mt-1 text-lg font-bold">{titel}</h2>
                <p className="mt-1 text-fliess text-ink-muted">{text}</p>
              </Card>
            </li>
          ))}
        </ol>

        <EmpfehlenFormular />

        <section id="bedingungen" aria-labelledby="bedingungen-titel" className="scroll-mt-24 text-lesen">
          <h2 id="bedingungen-titel" className="text-2xl font-bold">Teilnahmebedingungen</h2>
          <ul className="mt-3 list-disc space-y-2 pl-5 text-fliess">
            <li>Mitmachen können volljährige Personen. Wir speichern nur deinen Namen und deine E-Mail-Adresse.</li>
            <li>Der Empfehlungscode gilt für Abschlussjahrgänge. Er muss beim Anlegen der Aktion angegeben werden; nachträglich ordnen wir nichts zu.</li>
            <li>
              Die Prämie von {euroGanz(EMPFEHLUNG_PRAEMIE)} entsteht, wenn die Aktion abgeschlossen ist – also geliefert und von der Gruppe bezahlt – und dabei
              mindestens {EMPFEHLUNG_MIN_ARTIKEL} Artikel verkauft wurden. Abgesagte Aktionen zählen nicht.
            </li>
            <li>Wer sich als Kontaktperson selbst empfiehlt (gleiche E-Mail-Adresse), bekommt keine Prämie.</li>
            <li>Wir zahlen die Prämie bar oder per Überweisung aus und melden uns dazu bei dir. Über die Website wird nie Geld überwiesen oder eingesammelt.</li>
            {/* Vor dem Start rechtlich und steuerlich prüfen lassen (siehe README, Empfehlungsprogramm). */}
            <li>Prämien können steuerpflichtig sein; darum kümmerst du dich selbst.</li>
          </ul>
        </section>
      </Container>
    </>
  );
}
