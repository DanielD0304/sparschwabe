// Start-Assistent (Paket 14): Kontaktperson hakt Schritte der Checkliste ab. Der Fortschritt wird in der Aktion gespeichert.
// Nur mit gültigem Verwaltungslink (k im Body) – eine Admin-Sitzung allein reicht hier bewusst nicht.
import { START_SCHRITTE } from "@/data/types";
import { begrenzt, fehler, jsonBody, ok, sicher, text, verwaltungslinkGueltig } from "@/server/http";
import { Ablehnung, ladeAktion, startHakenSetzen } from "@/server/repo";

export const runtime = "nodejs";

export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  return sicher(async () => {
    if (await begrenzt(req, "start", 120, 10 * 60_000)) return fehler(429, "Zu viele Anfragen.");
    const { code } = await params;
    const b = await jsonBody(req);
    const geladen = await ladeAktion(code);
    // Gleiche Antwort für „gibt es nicht“ und „kein Zugriff“ – verrät nicht, welche Codes existieren.
    if (!geladen || !verwaltungslinkGueltig(text(b.k, 100), geladen.token)) return fehler(404, "Aktion nicht gefunden oder Verwaltungslink ungültig.");
    const schritt = START_SCHRITTE.find((s) => s === b.schritt);
    if (!schritt || typeof b.erledigt !== "boolean") throw new Ablehnung(400, "Ungültige Anfrage.");
    const aktion = await startHakenSetzen(geladen.aktion.code, schritt, b.erledigt);
    return ok({ startHaken: aktion.startHaken ?? {} });
  });
}
