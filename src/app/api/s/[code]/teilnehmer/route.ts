// Mitmachen-Link: Teilnehmende tragen sich mit Namen ein und bekommen ihren persönlichen Bestell-Link.
import { begrenzt, fehler, jsonBody, ok, sicher, text } from "@/server/http";
import { Ablehnung, teilnehmerEintragen } from "@/server/repo";

export const runtime = "nodejs";

export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  return sicher(async () => {
    if (begrenzt(req, "mitmachen", 20, 10 * 60_000)) return fehler(429, "Zu viele Anmeldungen in kurzer Zeit. Bitte später noch einmal versuchen.");
    const { code } = await params;
    const b = await jsonBody(req);
    // Mehrfache Leerzeichen zusammenfassen, damit „Ben  M.“ und „Ben M.“ dieselbe Person sind
    const name = text(b.name, 60).replace(/\s+/g, " ");
    if (name.length < 2) throw new Ablehnung(400, "Bitte gib deinen Namen ein (z. B. Vorname und erster Buchstabe des Nachnamens).");
    const t = await teilnehmerEintragen(code, name);
    return ok({ teilnehmer: t }, 201);
  });
}
