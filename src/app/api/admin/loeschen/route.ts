// Löschfrist sofort anwenden (Button im internen Bereich) – dasselbe wie der tägliche Cron-Lauf. Rolle admin.
import { protokollieren } from "@/server/adminKonten";
import { adminPruefen, ok, sicher } from "@/server/http";
import { loeschfristAnwenden, loeschfristTage } from "@/server/loeschen";

export const runtime = "nodejs";

export async function POST() {
  return sicher(async () => {
    const nutzer = await adminPruefen("admin");
    const ergebnis = await loeschfristAnwenden();
    await protokollieren(nutzer, "loeschfrist_angewendet", { details: ergebnis });
    return ok({ ...ergebnis, fristTage: loeschfristTage() });
  });
}
