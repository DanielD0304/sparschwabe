import type { Metadata } from "next";
import { SchlankerRahmen } from "@/components/SchlankerRahmen";
import { NICHT_INDEXIEREN } from "@/lib/seo";

// Persönlicher Bestelllink aus der Mail – privat, nicht in Suchmaschinen und ohne Referrer an andere Seiten.
export const metadata: Metadata = { robots: NICHT_INDEXIEREN, referrer: "no-referrer" };

export default function BestellungLayout({ children }: { children: React.ReactNode }) {
  return <SchlankerRahmen hinweis="Deine Bestellung">{children}</SchlankerRahmen>;
}
