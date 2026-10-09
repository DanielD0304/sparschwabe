import type { Metadata } from "next";
import { Rechtsseite } from "@/components/Rechtsseite";
import { NICHT_INDEXIEREN, seite } from "@/lib/seo";

export const metadata: Metadata = seite("Hinweise für Bestellende", "Hinweise für Bestellende", "/hinweise-bestellende", { robots: NICHT_INDEXIEREN });
export const dynamic = "force-static";

// Text: src/content/recht/hinweise-bestellende.md
export default function Seite() {
  return <Rechtsseite name="hinweise-bestellende" />;
}
