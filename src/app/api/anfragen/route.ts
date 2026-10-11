// Anfragen über die Website: Nachricht, Rückruf, Musterpaket, Hersteller & Partner (Feld „art“, siehe src/lib/anfragen.ts).
// Speichern + Mail ans Team. Bearbeitung im internen Bereich unter /admin/anfragen.
import { anfragePruefen } from "@/lib/anfragen";
import type { BotFormular } from "@/lib/botSchutz";
import { anfrageSpeichern } from "@/server/anfragen";
import { begrenzt, botPruefung, fehler, jsonBody, ok, sicher } from "@/server/http";
import { anfrageTeamMail, kontaktMail, sendeMailSicher } from "@/server/mail";
import { Ablehnung } from "@/server/repo";

export const runtime = "nodejs";

export async function POST(req: Request) {
  return sicher(async () => {
    if (await begrenzt(req, "anfrage", 5, 10 * 60_000)) return fehler(429, "Zu viele Anfragen. Bitte später noch einmal versuchen.");
    const b = await jsonBody(req);
    const { anfrage, fehler: grund } = anfragePruefen(b);
    if (!anfrage) throw new Ablehnung(400, grund);
    if (botPruefung(b, anfrage.art as BotFormular)) return ok({ ok: true }, 201); // still ablehnen
    const gespeichert = await anfrageSpeichern(anfrage);
    await sendeMailSicher(anfrage.art === "kontakt" ? kontaktMail(anfrage) : anfrageTeamMail(gespeichert));
    return ok({ ok: true }, 201);
  });
}
