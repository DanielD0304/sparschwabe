// Kontaktformular: speichern + Mail ans Team.
import { begrenzt, botPruefung, EMAIL, fehler, jsonBody, ok, sicher, text } from "@/server/http";
import { kontaktMail, sendeMailSicher } from "@/server/mail";
import { Ablehnung, kontaktSpeichern } from "@/server/repo";

export const runtime = "nodejs";

export async function POST(req: Request) {
  return sicher(async () => {
    if (await begrenzt(req, "kontakt", 5, 10 * 60_000)) return fehler(429, "Zu viele Nachrichten. Bitte später noch einmal versuchen.");
    const b = await jsonBody(req);
    const k = { name: text(b.name, 120), email: text(b.email, 200), gruppe: text(b.gruppe, 160), nachricht: text(b.nachricht, 4000) };
    if (k.name.length < 2 || !EMAIL.test(k.email) || k.nachricht.length < 10) throw new Ablehnung(400, "Bitte Name, E-Mail und eine Nachricht angeben.");
    if (botPruefung(b, "kontakt")) return ok({ ok: true }, 201); // still ablehnen
    await kontaktSpeichern(k);
    await sendeMailSicher(kontaktMail(k));
    return ok({ ok: true }, 201);
  });
}
