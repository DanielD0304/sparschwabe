// Übergabeliste (Paket 13): Kontaktperson hakt je Bestellung „übergeben“ bzw. „kassiert“ ab.
// Nur mit gültigem Verwaltungslink (k im Body) – eine Admin-Sitzung allein reicht hier bewusst nicht.
import type { UebergabeFeld } from "@/lib/berechnungen";
import { begrenzt, fehler, jsonBody, ok, sicher, text, verwaltungslinkGueltig } from "@/server/http";
import { Ablehnung, ladeAktion, uebergabeSetzen } from "@/server/repo";

export const runtime = "nodejs";

const FELDER: readonly UebergabeFeld[] = ["uebergeben", "kassiert"];

export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  return sicher(async () => {
    // Großzügiger als andere Verwaltungsaktionen: bei vielen Bestellungen kommen viele Haken hintereinander.
    if (await begrenzt(req, "uebergabe", 600, 10 * 60_000)) return fehler(429, "Zu viele Anfragen.");
    const { code } = await params;
    const b = await jsonBody(req);
    const geladen = await ladeAktion(code);
    // Gleiche Antwort für „gibt es nicht“ und „kein Zugriff“ – verrät nicht, welche Codes existieren.
    if (!geladen || !verwaltungslinkGueltig(text(b.k, 100), geladen.token)) return fehler(404, "Aktion nicht gefunden oder Verwaltungslink ungültig.");
    const feld = FELDER.find((f) => f === b.feld);
    if (!feld || typeof b.erledigt !== "boolean") throw new Ablehnung(400, "Ungültige Anfrage.");
    const bestellung = await uebergabeSetzen(geladen.aktion.code, text(b.bestellungId, 60), feld, b.erledigt);
    return ok({ bestellung: { id: bestellung.id, uebergebenAm: bestellung.uebergebenAm, kassiertAm: bestellung.kassiertAm } });
  });
}
