import { ArrowRight, Gift } from "lucide-react";
import Link from "next/link";
import { EMPFEHLUNG_PRAEMIE } from "@/lib/brand";
import { euroGanz } from "@/lib/utils";
import { Button } from "./ui/button";
import { Container } from "./ui/misc";

// Hinweis aufs Empfehlungsprogramm (Startseite, Zielgruppenseiten). Text je Seite anpassbar.
export function EmpfehlenTeaser({ text = "Du kennst einen Verein, eine Schulklasse oder einen Abijahrgang, der Geld braucht? Gib deinen Empfehlungscode weiter – für jede abgeschlossene Aktion bekommst du eine Prämie." }: { text?: string }) {
  return (
    <section aria-labelledby="empfehlen-teaser-titel" className="py-14 sm:py-20">
      <Container>
        <div className="grid items-center gap-6 rounded-card border-2 border-money/20 bg-money-soft p-8 sm:p-12 lg:grid-cols-[auto_1fr_auto]">
          <p className="tabular font-display text-6xl font-extrabold text-money sm:text-7xl" aria-hidden>{euroGanz(EMPFEHLUNG_PRAEMIE)}</p>
          <div>
            <p className="flex items-center gap-2 text-sm font-bold uppercase tracking-[0.12em] text-money"><Gift className="size-4" aria-hidden /> Empfehlen lohnt sich</p>
            <h2 id="empfehlen-teaser-titel" className="mt-2 text-3xl font-bold sm:text-4xl"><span className="sr-only">{euroGanz(EMPFEHLUNG_PRAEMIE)} </span>Für jede Gruppe, die du uns bringst.</h2>
            <p className="mt-3 max-w-2xl text-lg text-ink-muted">{text}</p>
          </div>
          <Button asChild size="lg" className="bg-money hover:bg-money-hover">
            <Link href="/empfehlen">Code holen <ArrowRight /></Link>
          </Button>
        </div>
      </Container>
    </section>
  );
}
