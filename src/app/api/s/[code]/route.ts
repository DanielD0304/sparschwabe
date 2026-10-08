// Öffentliche Daten für Sammel-Link und Mitmachen-Seite (keine Bestellerdaten).
import { fehler, ok, sicher } from "@/server/http";
import { oeffentlicheAktion } from "@/server/oeffentlich";
import { ladeAktion, ladeBestellungen, ladeKampagnen } from "@/server/repo";

export const runtime = "nodejs";

export async function GET(_req: Request, { params }: { params: Promise<{ code: string }> }) {
  return sicher(async () => {
    const { code } = await params;
    const geladen = await ladeAktion(code);
    if (!geladen) return fehler(404, "Diese Aktion gibt es nicht.");
    const [bestellungen, kampagnen] = await Promise.all([ladeBestellungen(code), ladeKampagnen()]);
    return ok(oeffentlicheAktion(geladen.aktion, bestellungen, kampagnen));
  });
}
