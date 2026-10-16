// Alle Anfragen über die Website (AD-09), neueste zuerst. Lesen für alle Rollen.
import { ladeAnfragen } from "@/server/anfragen";
import { adminPruefen, ok, sicher } from "@/server/http";

export const runtime = "nodejs";

export async function GET() {
  return sicher(async () => {
    await adminPruefen("lesen");
    return ok({ anfragen: await ladeAnfragen() });
  });
}
