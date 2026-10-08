import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";

// Interner Bereich: nie in Suchmaschinen.
export const metadata: Metadata = {
  title: { default: "Interner Bereich", template: `%s · ${BRAND}` },
  robots: { index: false, follow: false },
};

export default function AdminRoot({ children }: { children: React.ReactNode }) {
  return children;
}
