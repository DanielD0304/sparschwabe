import type { Metadata } from "next";
import { KontaktFormular, type KontaktArt } from "./KontaktFormular";
import { seite } from "@/lib/seo";

export const metadata: Metadata = seite(
  "Kontakt, Rückruf und Musterpaket",
  "Fragen zur Spendenaktion für euren Verein oder eure Schulklasse? Schreibt uns, lasst euch zurückrufen oder fordert ein Musterpaket an.",
  "/kontakt",
);

// ?art=rueckruf bzw. ?art=musterpaket öffnet direkt die passende Auswahl (z. B. für Links von anderen Seiten).
export default async function KontaktPage({ searchParams }: { searchParams: Promise<{ art?: string }> }) {
  const { art } = await searchParams;
  const startArt: KontaktArt = art === "rueckruf" || art === "musterpaket" ? art : "kontakt";
  return <KontaktFormular key={startArt} startArt={startArt} />;
}
