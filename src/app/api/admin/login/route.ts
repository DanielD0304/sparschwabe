// Anmeldelink anfordern: Für aktive Konten geht ein Link per Mail raus (15 Minuten gültig, einmal verwendbar).
// Die Antwort ist immer gleich – sie verrät nicht, welche Adressen ein Konto haben.
import { anmeldelinkAnfordern } from "@/server/adminKonten";
import { begrenzt, EMAIL, fehler, jsonBody, ok, sicher, text } from "@/server/http";
import { adminAnmeldeMail, sendeMailSicher } from "@/server/mail";
import { erlaubt } from "@/lib/rateLimit";

export const runtime = "nodejs";

export async function POST(req: Request) {
  return sicher(async () => {
    if (await begrenzt(req, "login", 10, 15 * 60_000)) return fehler(429, "Zu viele Versuche. Bitte in 15 Minuten erneut probieren.");
    const email = text((await jsonBody(req)).email, 200).toLowerCase();
    if (!EMAIL.test(email)) return fehler(400, "Bitte eine gültige E-Mail-Adresse eingeben.");
    // Je Adresse höchstens 5 Mails in 15 Minuten (kein Mail-Bombardement über wechselnde IPs)
    if (await erlaubt(`login-mail:${email}`, 5, 15 * 60_000)) {
      const link = await anmeldelinkAnfordern(email);
      if (link) await sendeMailSicher(adminAnmeldeMail(link.nutzer, link.schluessel));
    }
    return ok({ ok: true });
  });
}
