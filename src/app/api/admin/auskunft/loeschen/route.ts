// Löschung auf Anfrage: Daten zu einer E-Mail-Adresse löschen bzw. anonymisieren (Beträge bleiben).
import { EMAIL, fehler, istAdmin, jsonBody, ok, sicher, text } from "@/server/http";
import { auskunftLoeschen } from "@/server/loeschen";
import { Ablehnung } from "@/server/repo";

export const runtime = "nodejs";

export async function POST(req: Request) {
  return sicher(async () => {
    if (!(await istAdmin())) return fehler(401, "Bitte anmelden.");
    const email = text((await jsonBody(req)).email, 200);
    if (!EMAIL.test(email)) throw new Ablehnung(400, "Bitte eine gültige E-Mail-Adresse eingeben.");
    return ok(await auskunftLoeschen(email));
  });
}
