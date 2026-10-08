import type { Metadata } from "next";
import { Suspense } from "react";
import { Seitenkopf } from "@/components/ui/misc";
import { Ladezustand } from "@/components/ui/zustaende";
import { Katalog } from "./Katalog";
import { seite } from "@/lib/seo";

export const metadata: Metadata = seite(
  "Produkte für eure Spendenaktion",
  "Socken, Bio-Gewürze, Honig, Kerzen, Trinkflaschen und mehr: 9 geschenktaugliche Produkte unter 20 €, ohne Größen und ohne Kühlung. Pro Artikel bleiben bis zu 7 € bei eurer Gruppe.",
  "/produkte",
);

export default function ProduktePage() {
  return (
    <>
      <Seitenkopf
        eyebrow="Sortiment"
        titel="Unsere Produkte"
        intro="Jedes Produkt muss sechs Regeln bestehen: keine Größen, keine Kühlung, mindestens 12 Monate haltbar, geschenktauglich, unter 20 € und für jedes Alter passend."
      />
      <Suspense fallback={<div className="mx-auto max-w-6xl px-4 py-10"><Ladezustand /></div>}>
        <Katalog />
      </Suspense>
    </>
  );
}
