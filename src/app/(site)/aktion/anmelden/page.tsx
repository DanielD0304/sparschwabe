import type { Metadata } from "next";
import { NICHT_INDEXIEREN } from "@/lib/seo";
import { AnmeldenFormular } from "./AnmeldenFormular";

export const metadata: Metadata = { title: "Mein Dashboard – Anmelden", robots: NICHT_INDEXIEREN };

export default async function AnmeldenPage({ searchParams }: { searchParams: Promise<{ code?: string | string[] }> }) {
  const { code } = await searchParams;
  return <AnmeldenFormular code={typeof code === "string" ? code.slice(0, 12).toUpperCase() : ""} />;
}
