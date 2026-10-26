// Anmeldung im Dashboard mit Aktionscode und Passwort (statt Verwaltungslink aus der Mail).
// Antwortet bei falschem Code, falschem Passwort oder ohne festgelegtes Passwort immer gleich. Begrenzt je IP und je Code.
import { erlaubt } from "@/lib/rateLimit";
import { begrenzt, botPruefung, fehler, jsonBody, ok, sicher, text } from "@/server/http";
import { mitPasswortAnmelden } from "@/server/repo";

export const runtime = "nodejs";

const FALSCH = "Aktionscode oder Passwort stimmt nicht. Noch kein Passwort festgelegt? Dann über „Link verloren?“ einen neuen Verwaltungslink anfordern.";

export async function POST(req: Request) {
  return sicher(async () => {
    if (await begrenzt(req, "anmelden", 10, 15 * 60_000)) return fehler(429, "Zu viele Versuche. Bitte in 15 Minuten noch einmal.");
    const b = await jsonBody(req);
    const code = text(b.code, 20).toUpperCase();
    const passwort = typeof b.passwort === "string" ? b.passwort.slice(0, 200) : "";
    if (!code || !passwort) return fehler(400, "Bitte Aktionscode und Passwort eingeben.");
    if (botPruefung(b, "anmelden")) return fehler(401, FALSCH);
    // Zusätzlich je Aktion begrenzt, damit niemand ein Passwort über viele IP-Adressen durchprobiert
    if (!(await erlaubt(`anmelden-code:${code}`, 20, 60 * 60_000))) return fehler(429, "Zu viele Versuche für diese Aktion. Bitte später noch einmal.");
    const treffer = await mitPasswortAnmelden(code, passwort);
    if (!treffer) return fehler(401, FALSCH);
    return ok(treffer);
  });
}
