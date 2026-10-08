import type { Metadata } from "next";
import { KontaktFormular } from "./KontaktFormular";
import { seite } from "@/lib/seo";

export const metadata: Metadata = seite("Kontakt", "Fragen zur Spendenaktion für euren Verein oder eure Schulklasse? Schreibt uns – wir melden uns am nächsten Werktag.", "/kontakt");

export default function KontaktPage() {
  return <KontaktFormular />;
}