// Anmeldelink einlösen (POST von der Login-Seite, nicht beim bloßen Öffnen des Links – Mail-Scanner rufen Links vorab auf).
import { cookieOptionen, ADMIN_COOKIE } from "@/lib/adminAuth";
import { anmeldelinkEinloesen } from "@/server/adminKonten";
import { begrenzt, fehler, jsonBody, ok, sicher, text } from "@/server/http";

export const runtime = "nodejs";

export async function POST(req: Request) {
  return sicher(async () => {
    if (await begrenzt(req, "login-link", 20, 15 * 60_000)) return fehler(429, "Zu viele Versuche. Bitte in 15 Minuten erneut probieren.");
    const body = await jsonBody(req);
    const schluessel = text(body.t, 100);
    if (!schluessel) return fehler(400, "Der Anmeldelink ist unvollständig.");
    const { nutzer, sitzung } = await anmeldelinkEinloesen(schluessel, new Date(), body.merken === true);
    const res = ok({ name: nutzer.name });
    res.cookies.set(ADMIN_COOKIE, sitzung.wert, cookieOptionen(sitzung.ablauf));
    return res;
  });
}
