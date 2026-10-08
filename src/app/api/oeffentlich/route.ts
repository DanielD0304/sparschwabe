// Daten für die Startseite: laufende Kampagne und (im Demo-Modus) zwei Beispielaktionen.
import type { StartseitenDaten } from "@/data/api";
import { ok, sicher } from "@/server/http";
import { oeffentlicheAktion } from "@/server/oeffentlich";
import { ladeAktion, ladeBestellungen, ladeKampagnen } from "@/server/repo";
import { demoAktiv, demoToken } from "@/server/seed";

export const runtime = "nodejs";

export async function GET() {
  return sicher(async () => {
    const kampagnen = await ladeKampagnen();
    const jetzt = Date.now();
    const kampagne = kampagnen.find((k) => k.aktiv && new Date(k.start).getTime() <= jetzt && jetzt <= new Date(k.ende).getTime()) ?? null;

    const beispiele: StartseitenDaten["beispiele"] = [];
    if (demoAktiv()) {
      for (const code of ["TSV7K2", "KLA5B9"]) {
        const geladen = await ladeAktion(code);
        if (!geladen) continue;
        const o = oeffentlicheAktion(geladen.aktion, await ladeBestellungen(code), kampagnen);
        beispiele.push({ aktion: o.aktion, kennzahlen: o.kennzahlen, dashboardLink: geladen.token === demoToken(code) ? `/aktion/${code}?k=${geladen.token}` : null });
      }
    }
    return ok<StartseitenDaten>({ beispiele, kampagne });
  });
}
