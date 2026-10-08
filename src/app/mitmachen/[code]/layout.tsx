import type { Metadata } from "next";
import { SchlankerRahmen } from "@/components/SchlankerRahmen";
import { NICHT_INDEXIEREN } from "@/lib/seo";

export const metadata: Metadata = { title: "Mitmachen", robots: NICHT_INDEXIEREN };

export default function MitmachenLayout({ children }: { children: React.ReactNode }) {
  return <SchlankerRahmen hinweis="Für Teilnehmende">{children}</SchlankerRahmen>;
}
