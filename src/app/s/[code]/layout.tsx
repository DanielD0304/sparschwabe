import type { Metadata } from "next";
import { SchlankerRahmen } from "@/components/SchlankerRahmen";
import { PROTOTYP } from "@/lib/brand";
import { NICHT_INDEXIEREN } from "@/lib/seo";

// Sammel-Links sind privat (Gruppen- und Bestelldaten) – nicht in Suchmaschinen.
export const metadata: Metadata = { robots: NICHT_INDEXIEREN };

export default function SammelLayout({ children }: { children: React.ReactNode }) {
  return <SchlankerRahmen hinweis={PROTOTYP ? "Demo-Bestellseite" : "Bestellseite"}>{children}</SchlankerRahmen>;
}
