// Demo-Daten zurücksetzen – nur möglich, wenn DEMO_DATEN=true (im echten Betrieb gesperrt). Rolle admin.
import { protokollieren } from "@/server/adminKonten";
import { adminPruefen, fehler, ok, sicher } from "@/server/http";
import { db } from "@/server/db";
import { demoAktiv, demoZuruecksetzen } from "@/server/seed";

export const runtime = "nodejs";

export async function POST() {
  return sicher(async () => {
    const nutzer = await adminPruefen("admin");
    if (!demoAktiv()) return fehler(403, "Nur im Demo-Modus möglich (DEMO_DATEN=true).");
    await demoZuruecksetzen(await db());
    await protokollieren(nutzer, "demo_zurueckgesetzt");
    return ok({ ok: true });
  });
}
