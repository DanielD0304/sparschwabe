// Demo-Daten zurücksetzen – nur möglich, wenn DEMO_DATEN=true (im echten Betrieb gesperrt).
import { fehler, istAdmin, ok, sicher } from "@/server/http";
import { db } from "@/server/db";
import { demoAktiv, demoZuruecksetzen } from "@/server/seed";

export const runtime = "nodejs";

export async function POST() {
  return sicher(async () => {
    if (!(await istAdmin())) return fehler(401, "Bitte anmelden.");
    if (!demoAktiv()) return fehler(403, "Nur im Demo-Modus möglich (DEMO_DATEN=true).");
    await demoZuruecksetzen(await db());
    return ok({ ok: true });
  });
}
