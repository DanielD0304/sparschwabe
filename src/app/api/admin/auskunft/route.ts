// Auskunft auf Anfrage: alle gespeicherten Daten zu einer E-Mail-Adresse (POST, damit die Adresse nicht in URLs und Logs landet).
// Nur lesend (auch „nur_lesen“), wird aber protokolliert – ohne die Adresse selbst.
import { protokollieren } from "@/server/adminKonten";
import { adminPruefen, EMAIL, jsonBody, ok, sicher, text } from "@/server/http";
import { auskunft } from "@/server/loeschen";
import { Ablehnung } from "@/server/repo";

export const runtime = "nodejs";

export async function POST(req: Request) {
  return sicher(async () => {
    const nutzer = await adminPruefen("lesen");
    const email = text((await jsonBody(req)).email, 200);
    if (!EMAIL.test(email)) throw new Ablehnung(400, "Bitte eine gültige E-Mail-Adresse eingeben.");
    const ergebnis = await auskunft(email);
    await protokollieren(nutzer, "auskunft_abgefragt", {
      details: {
        aktionen: ergebnis.aktionenAlsKontaktperson.length,
        bestellungen: ergebnis.bestellungen.length,
        kontaktanfragen: ergebnis.kontaktanfragen.length,
        werbende: ergebnis.werbende.length,
      },
    });
    return ok(ergebnis);
  });
}
