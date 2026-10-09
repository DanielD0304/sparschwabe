// Bestellung über den Sammel-Link (öffentlich). Preise rechnet der Server. Gespeichert wird „unbestaetigt“;
// die bestellende Person bekommt eine Mail mit Bestätigungslink (/bestellung/[token]), erst danach geht die Mail ans Team.
import type { Bestellung } from "@/data/types";
import { bestellWerte } from "@/lib/berechnungen";
import { neueId } from "@/lib/utils";
import { begrenzt, botPruefung, EMAIL, fehler, jsonBody, ok, sicher, text } from "@/server/http";
import { bestaetigungsMail, sendeMailSicher } from "@/server/mail";
import { positionenPruefen } from "@/server/oeffentlich";
import { Ablehnung, bestellungSpeichern } from "@/server/repo";

export const runtime = "nodejs";

export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  return sicher(async () => {
    if (await begrenzt(req, "sammellink", 30, 10 * 60_000)) return fehler(429, "Zu viele Bestellungen in kurzer Zeit. Bitte später noch einmal versuchen.");
    const { code } = await params;
    const b = await jsonBody(req);
    const name = text(b.name, 120);
    const email = text(b.email, 200);
    if (name.length < 2) throw new Ablehnung(400, "Bitte gib deinen Namen an.");
    if (!EMAIL.test(email)) throw new Ablehnung(400, "Bitte gib eine gültige E-Mail-Adresse an.");

    const daten = {
      code,
      teilnehmerId: text(b.teilnehmerId, 60) || null,
      besteller: { name, email },
      positionen: positionenPruefen(b.positionen),
      quelle: "sammellink" as const,
    };
    if (botPruefung(b, "sammellink")) {
      // still ablehnen: Antwort sieht aus wie eine echte Bestellung, gespeichert und gemailt wird nichts
      const { code: _, ...rest } = daten;
      const schein: Bestellung = { ...rest, id: neueId("b"), aktionCode: code.toUpperCase(), datum: new Date().toISOString(), status: "unbestaetigt", bestaetigtAm: null, aenderungen: [] };
      return ok({ bestellung: schein, werte: bestellWerte(schein) }, 201);
    }
    const { bestellung, aktion, zugriffsToken } = await bestellungSpeichern(daten);
    await sendeMailSicher(bestaetigungsMail(aktion, bestellung, zugriffsToken));
    // Antwort ohne Bestellerdaten anderer – nur die eigene Bestellung und ihr Wert
    return ok({ bestellung, werte: bestellWerte(bestellung) }, 201);
  });
}
