import type { Metadata } from "next";
import { Rechtsseite } from "@/components/Rechtsseite";
import { NICHT_INDEXIEREN, seite } from "@/lib/seo";

export const metadata: Metadata = seite("Nutzungsbedingungen für Gruppen", "Nutzungsbedingungen für Gruppen", "/nutzungsbedingungen", { robots: NICHT_INDEXIEREN });
export const dynamic = "force-static";

// Text: src/content/recht/nutzungsbedingungen.md
export default function Seite() {
  return <Rechtsseite name="nutzungsbedingungen" />;
}
