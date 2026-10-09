// Löschung auf Anfrage: Daten zu einer E-Mail-Adresse löschen bzw. anonymisieren (Beträge bleiben). Rolle admin.
// Im Protokoll nur die Anzahl, nicht die Adresse.
import { protokollieren } from "@/server/adminKonten";
import { adminPruefen, EMAIL, jsonBody, ok, sicher, text } from "@/server/http";
import { auskunftLoeschen } from "@/server/loeschen";
import { Ablehnung } from "@/server/repo";

export const runtime = "nodejs";

export async function POST(req: Request) {
  return sicher(async () => {
    const nutzer = await adminPruefen("admin");
    const email = text((await jsonBody(req)).email, 200);
    if (!EMAIL.test(email)) throw new Ablehnung(400, "Bitte eine gültige E-Mail-Adresse eingeben.");
    const ergebnis = await auskunftLoeschen(email);
    await protokollieren(nutzer, "auskunft_geloescht", { details: ergebnis });
    return ok(ergebnis);
  });
}
