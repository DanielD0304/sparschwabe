// Empfehlungsprogramm: Anmeldung als werbende Person. Die Antwort ist immer gleich – Code und Statuslink kommen nur per Mail,
// damit niemand über das Formular herausfindet, ob eine Adresse schon angemeldet ist.
import { begrenzt, botPruefung, EMAIL, fehler, jsonBody, ok, sicher, text } from "@/server/http";
import { werbendeAnmelden } from "@/server/empfehlungen";
import { sendeMailSicher, werbendeAnmeldungMail } from "@/server/mail";
import { Ablehnung } from "@/server/repo";

export const runtime = "nodejs";

export async function POST(req: Request) {
  return sicher(async () => {
    if (await begrenzt(req, "empfehlen", 5, 10 * 60_000)) return fehler(429, "Zu viele Anmeldungen. Bitte später noch einmal versuchen.");
    const b = await jsonBody(req);
    const daten = { name: text(b.name, 120), email: text(b.email, 200) };
    if (daten.name.length < 2 || !EMAIL.test(daten.email)) throw new Ablehnung(400, "Bitte Name und E-Mail-Adresse angeben.");
    if (b.volljaehrig !== true) throw new Ablehnung(400, "Mitmachen können nur volljährige Personen. Bitte bestätige das.");
    if (b.bedingungen !== true) throw new Ablehnung(400, "Bitte bestätige die Teilnahmebedingungen.");
    if (botPruefung(b, "empfehlen")) return ok({ ok: true }, 201); // still ablehnen
    const { werbende, statusToken } = await werbendeAnmelden(daten);
    await sendeMailSicher(werbendeAnmeldungMail(werbende, statusToken));
    return ok({ ok: true }, 201);
  });
}
