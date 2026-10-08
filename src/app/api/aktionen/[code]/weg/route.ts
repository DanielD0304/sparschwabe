// Kampagnenweg: Belohnung auf einer erreichten Stufe wählen (Dashboard der Gruppe).
import { SPUREN, type Spur } from "@/data/types";
import { darfVerwalten, fehler, jsonBody, ok, sicher, text } from "@/server/http";
import { Ablehnung, ladeAktion, wegWaehlen } from "@/server/repo";

export const runtime = "nodejs";

export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  return sicher(async () => {
    const { code } = await params;
    const b = await jsonBody(req);
    const geladen = await ladeAktion(code);
    if (!geladen || !(await darfVerwalten(text(b.k, 100), geladen.token))) return fehler(404, "Aktion nicht gefunden oder Verwaltungslink ungültig.");
    const spur = b.spur as Spur;
    const abArtikeln = Number(b.abArtikeln);
    if (!SPUREN.includes(spur) || !Number.isInteger(abArtikeln)) throw new Ablehnung(400, "Ungültige Auswahl.");
    await wegWaehlen(code, abArtikeln, spur);
    return ok({ ok: true });
  });
}
