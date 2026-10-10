import type { Metadata } from "next";
import { NICHT_INDEXIEREN } from "@/lib/seo";

// Druckansicht der Übergabeliste (Paket 13) – privat, ohne Website-Rahmen, nicht in Suchmaschinen, ohne Referrer.
export const metadata: Metadata = { title: "Übergabeliste", robots: NICHT_INDEXIEREN, referrer: "no-referrer" };

export default function UebergabeDruckLayout({ children }: { children: React.ReactNode }) {
  return <main id="inhalt" className="flex-1">{children}</main>;
}
