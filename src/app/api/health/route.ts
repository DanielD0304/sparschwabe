// Health-Check für einen externen Verfügbarkeitsdienst (Paket 16): 200 mit Status, Version und Umgebung, wenn die
// Datenbank antwortet, sonst 503. Öffentlich, ohne Geheimnisse und ohne Daten.
import { NextResponse } from "next/server";
import { umgebung, version } from "@/lib/umgebung";
import { datenbankPruefen } from "@/server/betrieb";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const datenbank = await datenbankPruefen();
  const v = version();
  return NextResponse.json(
    {
      status: datenbank.ok ? "ok" : "fehler",
      version: v.version,
      commit: v.commit,
      umgebung: umgebung(),
      datenbank: datenbank.ok ? "ok" : "nicht erreichbar",
      dauerMs: datenbank.dauerMs,
      zeit: new Date().toISOString(),
    },
    { status: datenbank.ok ? 200 : 503, headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } },
  );
}

export const HEAD = async () => {
  const datenbank = await datenbankPruefen();
  return new Response(null, { status: datenbank.ok ? 200 : 503, headers: { "Cache-Control": "no-store" } });
};
