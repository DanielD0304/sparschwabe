import type { Metadata } from "next";
import Link from "next/link";
import { Container, Seitenkopf } from "@/components/ui/misc";
import { FAQ, type FaqEintrag } from "@/data/faq";
import { JsonLd } from "@/components/JsonLd";
import { seite } from "@/lib/seo";

export const metadata: Metadata = seite(
  "Häufige Fragen zur Spendenaktion",
  "Was kostet die Aktion? Wie kommt die Ware zu uns? Wann wird bezahlt? Antworten für Vereine, Lehrkräfte und Abikassen.",
  "/faq",
);

const REIHENFOLGE: FaqEintrag["kategorie"][] = ["Start", "Geld", "Verkauf", "Ware"];

export default function FaqPage() {
  return (
    <>
      <JsonLd
        daten={{
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: FAQ.map((f) => ({ "@type": "Question", name: f.frage, acceptedAnswer: { "@type": "Answer", text: f.antwort } })),
        }}
      />
      <Seitenkopf eyebrow="FAQ" titel="Häufige Fragen" intro="Kurze Antworten auf das, was Vorstände, Lehrkräfte und Abikassen am meisten wissen wollen." />
      <Container className="max-w-3xl py-12">
        {REIHENFOLGE.map((kat) => (
          <section key={kat} className="mb-10" aria-labelledby={`faq-${kat}`}>
            <h2 id={`faq-${kat}`} className="text-2xl font-bold">{kat}</h2>
            <div className="mt-4 space-y-3">
              {FAQ.filter((f) => f.kategorie === kat).map((f) => (
                <details key={f.frage} className="group rounded-card border border-line bg-surface p-5 open:shadow-sm">
                  <summary className="cursor-pointer text-lg font-semibold">{f.frage}</summary>
                  <p className="mt-3 text-lesen text-ink-muted">{f.antwort}</p>
                </details>
              ))}
            </div>
          </section>
        ))}
        <p className="text-ink-muted">
          Nicht dabei? <Link href="/kontakt" className="font-semibold text-primary hover:underline">Schreibt uns</Link>.
        </p>
      </Container>
    </>
  );
}
