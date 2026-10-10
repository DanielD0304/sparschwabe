import type { Metadata } from "next";
import { NICHT_INDEXIEREN } from "@/lib/seo";

// Druckvorlagen (Paket 14) – privat, ohne Website-Rahmen, nicht in Suchmaschinen, ohne Referrer.
export const metadata: Metadata = { title: "Druckvorlage", robots: NICHT_INDEXIEREN, referrer: "no-referrer" };

export default function DruckLayout({ children }: { children: React.ReactNode }) {
  return <main id="inhalt" className="flex-1">{children}</main>;
}
