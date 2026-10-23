import type { Metadata } from "next";
import { Suspense } from "react";
import { Container } from "@/components/ui/misc";
import { Ladezustand } from "@/components/ui/zustaende";
import { AktionStartenFlow } from "./AktionStartenFlow";
import { seite } from "@/lib/seo";

export const metadata: Metadata = seite(
  "Spendenaktion starten – kostenlos und ohne Risiko",
  "In fünf Minuten eine Spendenaktion für Verein, Schulklasse oder Abijahrgang anlegen. Erst Bestellungen sammeln, dann liefern wir genau das Bestellte – ohne Vorkasse, ohne Restware, mit persönlichen Bestell-Links für alle.",
  "/aktion-starten",
);

export default function AktionStartenPage() {
  return (
    <Suspense fallback={<Container className="py-12"><Ladezustand zeilen={4} /></Container>}>
      <AktionStartenFlow />
    </Suspense>
  );
}
