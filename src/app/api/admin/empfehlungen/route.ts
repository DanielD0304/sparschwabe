// Empfehlungsprogramm im internen Bereich: Werbende, geworbene Aktionen und Prämien (alle Rollen lesen).
import { adminPruefen, ok, sicher } from "@/server/http";
import { ladeEmpfehlungen } from "@/server/empfehlungen";

export const runtime = "nodejs";

export async function GET() {
  return sicher(async () => {
    await adminPruefen("lesen");
    return ok(await ladeEmpfehlungen());
  });
}
