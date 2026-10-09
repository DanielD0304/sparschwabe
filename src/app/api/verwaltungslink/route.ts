// „Link verloren?“: Aktionscode + E-Mail der Kontaktperson. Stimmt beides, gibt es einen neuen Verwaltungslink per Mail
// (der alte ist danach gesperrt). Die Antwort ist immer gleich – sie verrät nicht, ob es den Code gibt.
import { erlaubt } from "@/lib/rateLimit";
import { begrenzt, botPruefung, EMAIL, fehler, jsonBody, ok, sicher, text } from "@/server/http";
import { sendeMailSicher, verwaltungslinkMail } from "@/server/mail";
import { Ablehnung, verwaltungslinkAnfordern } from "@/server/repo";

export const runtime = "nodejs";

const NEUTRALE_ANTWORT = "Falls die Angaben stimmen, haben wir dir eine Mail mit dem neuen Verwaltungslink geschickt.";

export async function POST(req: Request) {
  return sicher(async () => {
    if (await begrenzt(req, "verwaltungslink-anfordern", 5, 60 * 60_000)) return fehler(429, "Zu viele Anfragen. Bitte später noch einmal versuchen.");
    const b = await jsonBody(req);
    const code = text(b.code, 20).toUpperCase();
    const email = text(b.email, 200);
    if (!code || !EMAIL.test(email)) throw new Ablehnung(400, "Bitte Aktionscode und E-Mail-Adresse angeben.");
    if (botPruefung(b, "verwaltungslink")) return ok({ meldung: NEUTRALE_ANTWORT });
    // Zusätzlich je Aktion begrenzt (still, nur wenn die Angaben stimmen), damit niemand die Kontaktperson mit Mails flutet.
    const neu = await verwaltungslinkAnfordern(code, email, () => erlaubt(`verwaltungslink-code:${code}`, 3, 60 * 60_000));
    if (neu) await sendeMailSicher(verwaltungslinkMail(neu.aktion, neu.token));
    return ok({ meldung: NEUTRALE_ANTWORT });
  });
}
