import type { Metadata } from "next";
import { Rechtsseite } from "@/components/Rechtsseite";
import { NICHT_INDEXIEREN, seite } from "@/lib/seo";

export const metadata: Metadata = seite("Impressum", "Impressum", "/impressum", { robots: NICHT_INDEXIEREN });
export const dynamic = "force-static";

// Text: src/content/recht/impressum.md
export default function Seite() {
  return <Rechtsseite name="impressum" />;
}
