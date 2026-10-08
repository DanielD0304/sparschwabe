import type { Metadata } from "next";
import { NICHT_INDEXIEREN } from "@/lib/seo";

// Dashboards sind privat – nicht in Suchmaschinen.
export const metadata: Metadata = { title: "Dashboard", robots: NICHT_INDEXIEREN };

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return children;
}
