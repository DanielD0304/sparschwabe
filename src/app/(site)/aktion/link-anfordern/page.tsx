import type { Metadata } from "next";
import { NICHT_INDEXIEREN } from "@/lib/seo";
import { LinkAnfordernFormular } from "./LinkAnfordernFormular";

export const metadata: Metadata = { title: "Verwaltungslink anfordern", robots: NICHT_INDEXIEREN };

export default async function LinkAnfordernPage({ searchParams }: { searchParams: Promise<{ code?: string | string[] }> }) {
  const { code } = await searchParams;
  return <LinkAnfordernFormular code={typeof code === "string" ? code.slice(0, 12) : ""} />;
}
