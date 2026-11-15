import type { Metadata } from "next";
import { Suspense } from "react";
import { Seitenkopf } from "@/components/ui/misc";
import { Ladezustand } from "@/components/ui/zustaende";
import { Katalog } from "./Katalog";
import { seite } from "@/lib/seo";
import { KATALOG_ANZEIGE } from "@/data/produkte";
import { anteilText } from "@/lib/vorlagen";

export const metadata: Metadata = seite(
  "Produkte für eure Spendenaktion",
  `Schwarzwald-Honig, Bio-Kaffee, Aleppo-Seifen, Saatgut und Pflanzsets: ${KATALOG_ANZEIGE.length} geschenktaugliche Produkte ohne Kühlung. Pro Artikel bleiben ${anteilText()} bei eurer Gruppe.`,
  "/produkte",
);

export default function ProduktePage() {
  return (
    <>
      <Seitenkopf
        eyebrow="Sortiment"
        titel="Unsere Produkte"
        intro="Honig aus dem Schwarzwald, Bio-Kaffee aus der Region, Seifen, Saatgut und Pflanzsets: geschenktauglich, ohne Kühlung und für jedes Alter passend. Jede Aktion bietet immer das ganze Sortiment."
      />
      <Suspense fallback={<div className="mx-auto max-w-6xl px-4 py-10"><Ladezustand /></div>}>
        <Katalog />
      </Suspense>
    </>
  );
}
