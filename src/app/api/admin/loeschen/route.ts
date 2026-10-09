// Löschfrist sofort anwenden (Button im internen Bereich) – dasselbe wie der tägliche Cron-Lauf.
import { fehler, istAdmin, ok, sicher } from "@/server/http";
import { loeschfristAnwenden, loeschfristTage } from "@/server/loeschen";

export const runtime = "nodejs";

export async function POST() {
  return sicher(async () => {
    if (!(await istAdmin())) return fehler(401, "Bitte anmelden.");
    return ok({ ...(await loeschfristAnwenden()), fristTage: loeschfristTage() });
  });
}
