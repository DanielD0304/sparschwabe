// Verfallene unbestätigte Sammel-Link-Bestellungen löschen (Button im internen Bereich).
import { fehler, istAdmin, ok, sicher } from "@/server/http";
import { verfalleneBestellungenLoeschen } from "@/server/repo";

export const runtime = "nodejs";

export async function POST() {
  return sicher(async () => {
    if (!(await istAdmin())) return fehler(401, "Bitte anmelden.");
    return ok({ geloescht: await verfalleneBestellungenLoeschen() });
  });
}
