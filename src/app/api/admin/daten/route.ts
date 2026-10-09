// Alle Daten für den internen Bereich.
import type { AdminDaten } from "@/data/api";
import { fehler, istAdmin, ok, sicher } from "@/server/http";
import { loeschfristTage } from "@/server/loeschen";
import { ladeAlles } from "@/server/repo";
import { demoAktiv } from "@/server/seed";

export const runtime = "nodejs";

export async function GET() {
  return sicher(async () => {
    if (!(await istAdmin())) return fehler(401, "Bitte anmelden.");
    return ok<AdminDaten>({ ...(await ladeAlles()), demo: demoAktiv(), loeschfristTage: loeschfristTage() });
  });
}
