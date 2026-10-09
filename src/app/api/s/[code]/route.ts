// Öffentliche Daten für Sammel-Link und Mitmachen-Seite (keine Bestellerdaten, keine Teilnehmer-IDs).
// ?t=<Schlüssel> aus dem persönlichen Link liefert zusätzlich den gekürzten Namen dieser Person.
import { fehler, ok, sicher, text } from "@/server/http";
import { oeffentlicheAktion } from "@/server/oeffentlich";
import { ladeAktion, ladeBestellungen, ladeKampagnen } from "@/server/repo";

export const runtime = "nodejs";

export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  return sicher(async () => {
    const { code } = await params;
    const geladen = await ladeAktion(code);
    if (!geladen) return fehler(404, "Diese Aktion gibt es nicht.");
    const schluessel = text(new URL(req.url).searchParams.get("t"), 100) || null;
    const [bestellungen, kampagnen] = await Promise.all([ladeBestellungen(code), ladeKampagnen()]);
    return ok(oeffentlicheAktion(geladen.aktion, bestellungen, kampagnen, schluessel));
  });
}
