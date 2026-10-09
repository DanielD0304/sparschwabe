// Verfallene unbestätigte Sammel-Link-Bestellungen löschen (Button im internen Bereich). Löschfunktion → Rolle admin.
import { protokollieren } from "@/server/adminKonten";
import { adminPruefen, ok, sicher } from "@/server/http";
import { verfalleneBestellungenLoeschen } from "@/server/repo";

export const runtime = "nodejs";

export async function POST() {
  return sicher(async () => {
    const nutzer = await adminPruefen("admin");
    const geloescht = await verfalleneBestellungenLoeschen();
    await protokollieren(nutzer, "bestellungen_aufgeraeumt", { details: { geloescht } });
    return ok({ geloescht });
  });
}
