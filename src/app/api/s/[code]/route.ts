// Öffentliche Daten für Sammel-Link und Mitmachen-Seite (keine Bestellerdaten, keine Teilnehmer-IDs).
// ?t=<Schlüssel> aus dem persönlichen Link liefert zusätzlich den gekürzten Namen dieser Person.
import { fehler, ok, sicher, text } from "@/server/http";
import { ladeOeffentlicheAktion } from "@/server/oeffentlich";

export const runtime = "nodejs";

export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  return sicher(async () => {
    const { code } = await params;
    const schluessel = text(new URL(req.url).searchParams.get("t"), 100) || null;
    const daten = await ladeOeffentlicheAktion(code, schluessel);
    if (!daten) return fehler(404, "Diese Aktion gibt es nicht.");
    return ok(daten);
  });
}
