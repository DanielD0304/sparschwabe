// Verwaltungslink im Dashboard erneuern: neuer Token, der alte ist sofort gesperrt. Der neue geht auch per Mail an die Kontaktperson.
import { begrenzt, darfVerwalten, fehler, jsonBody, ok, sicher, text } from "@/server/http";
import { sendeMailSicher, verwaltungslinkMail } from "@/server/mail";
import { ladeAktion, verwaltungsTokenErneuern } from "@/server/repo";

export const runtime = "nodejs";

export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  return sicher(async () => {
    if (await begrenzt(req, "verwaltungslink-erneuern", 10, 60 * 60_000)) return fehler(429, "Zu viele Anfragen. Bitte später noch einmal versuchen.");
    const { code } = await params;
    const b = await jsonBody(req);
    const geladen = await ladeAktion(code);
    if (!geladen || !(await darfVerwalten(text(b.k, 100), geladen.token))) return fehler(404, "Aktion nicht gefunden oder Verwaltungslink ungültig.");
    const { aktion, token } = await verwaltungsTokenErneuern(geladen.aktion.code);
    await sendeMailSicher(verwaltungslinkMail(aktion, token));
    return ok({ token });
  });
}
