// Lieferadresse der Kontaktperson (Paket 11) im Dashboard eintragen oder ändern – nur mit Verwaltungslink (oder Admin-Sitzung).
import { darfVerwalten, fehler, jsonBody, ok, sicher, text } from "@/server/http";
import { ladeAktion, lieferadresseSetzen } from "@/server/repo";

export const runtime = "nodejs";

export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  return sicher(async () => {
    const { code } = await params;
    const b = await jsonBody(req);
    const geladen = await ladeAktion(code);
    if (!geladen || !(await darfVerwalten(text(b.k, 100), geladen.token))) return fehler(404, "Aktion nicht gefunden oder Verwaltungslink ungültig.");
    const { aktion } = await lieferadresseSetzen(code, b.lieferadresse, "kontaktperson");
    return ok({ lieferadresse: aktion.lieferadresse ?? null });
  });
}
