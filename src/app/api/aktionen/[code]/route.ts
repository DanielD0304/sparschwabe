// Dashboard-Daten einer Aktion – nur mit Verwaltungslink (?k=…) oder Admin-Sitzung.
import type { DashboardDaten } from "@/data/api";
import { darfVerwalten, fehler, ok, sicher } from "@/server/http";
import { ladeAktion, ladeBestellungen, ladeKampagnen, ladeWeitereBestellungen } from "@/server/repo";

export const runtime = "nodejs";

export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  return sicher(async () => {
    const { code } = await params;
    const geladen = await ladeAktion(code);
    // Gleiche Antwort für „gibt es nicht“ und „kein Zugriff“ – verrät nicht, welche Codes existieren.
    if (!geladen || !(await darfVerwalten(new URL(req.url).searchParams.get("k"), geladen.token, "lesen"))) {
      return fehler(404, "Aktion nicht gefunden oder Verwaltungslink ungültig.");
    }
    const [bestellungen, weitereBestellungen, kampagnen] = await Promise.all([ladeBestellungen(code), ladeWeitereBestellungen(geladen.aktion), ladeKampagnen()]);
    return ok<DashboardDaten>({ aktion: geladen.aktion, bestellungen, weitereBestellungen, kampagnen });
  });
}
