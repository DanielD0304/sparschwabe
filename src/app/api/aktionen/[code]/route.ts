// Dashboard-Daten einer Aktion – nur mit Verwaltungslink (?k=…) oder Admin-Sitzung.
import type { DashboardDaten } from "@/data/api";
import { uebergabeliste, uebergabeMoeglich, UEBERGABE_STATUS, aktionStatus } from "@/lib/berechnungen";
import { startAssistentZeigen, startCheckliste } from "@/lib/startAssistent";
import { darfVerwalten, fehler, ok, sicher, verwaltungslinkGueltig } from "@/server/http";
import { abrechnungBerechnen, kurz, ladeRechnungen, ladeZahlungen } from "@/server/rechnungen";
import { aktionPasswortGesetzt, ladeAktion, ladeAnsprechpartner, ladeBestellungen, ladeKampagnen, ladeWeitereBestellungen } from "@/server/repo";

export const runtime = "nodejs";

export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  return sicher(async () => {
    const { code } = await params;
    const geladen = await ladeAktion(code);
    // Gleiche Antwort für „gibt es nicht“ und „kein Zugriff“ – verrät nicht, welche Codes existieren.
    const k = new URL(req.url).searchParams.get("k");
    if (!geladen || !(await darfVerwalten(k, geladen.token, "lesen"))) {
      return fehler(404, "Aktion nicht gefunden oder Verwaltungslink ungültig.");
    }
    const [bestellungen, weitereBestellungen, kampagnen, ansprechpartner, rechnungen, zahlungen, passwortGesetzt] = await Promise.all([
      ladeBestellungen(code),
      ladeWeitereBestellungen(geladen.aktion),
      ladeKampagnen(),
      ladeAnsprechpartner(geladen.aktion),
      ladeRechnungen(code),
      ladeZahlungen(code),
      aktionPasswortGesetzt(code),
    ]);
    const start = startCheckliste(geladen.aktion, bestellungen, verwaltungslinkGueltig(k, geladen.token));
    return ok<DashboardDaten>({
      aktion: geladen.aktion,
      bestellungen,
      weitereBestellungen,
      kampagnen,
      ansprechpartner,
      // Paket 12: gleiche Berechnung wie Rechnung und interner Bereich; Entwürfe und einzelne Zahlungen bleiben intern
      abrechnung: abrechnungBerechnen(geladen.aktion, bestellungen, kampagnen, rechnungen, zahlungen),
      rechnungen: rechnungen.filter((r) => r.status !== "entwurf").map(kurz),
      uebergabe: UEBERGABE_STATUS.includes(aktionStatus(geladen.aktion)) ? uebergabeliste(geladen.aktion, bestellungen) : null,
      abhaken: uebergabeMoeglich(geladen.aktion) && verwaltungslinkGueltig(k, geladen.token),
      start: startAssistentZeigen(geladen.aktion, start) ? start : null,
      passwortGesetzt,
    });
  });
}
