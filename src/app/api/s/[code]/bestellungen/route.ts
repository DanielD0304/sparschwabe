// Bestellung über den Sammel-Link (öffentlich). Preise rechnet der Server, Mail geht ans Team.
import { bestellWerte } from "@/lib/berechnungen";
import { begrenzt, EMAIL, fehler, jsonBody, ok, sicher, text } from "@/server/http";
import { bestellMail, sendeMailSicher } from "@/server/mail";
import { positionenPruefen } from "@/server/oeffentlich";
import { Ablehnung, bestellungSpeichern } from "@/server/repo";

export const runtime = "nodejs";

export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  return sicher(async () => {
    if (begrenzt(req, "sammellink", 30, 10 * 60_000)) return fehler(429, "Zu viele Bestellungen in kurzer Zeit. Bitte später noch einmal versuchen.");
    const { code } = await params;
    const b = await jsonBody(req);
    const name = text(b.name, 120);
    const email = text(b.email, 200);
    if (name.length < 2) throw new Ablehnung(400, "Bitte gib deinen Namen an.");
    if (!EMAIL.test(email)) throw new Ablehnung(400, "Bitte gib eine gültige E-Mail-Adresse an.");

    const { bestellung, aktion } = await bestellungSpeichern({
      code,
      teilnehmerId: text(b.teilnehmerId, 60) || null,
      besteller: { name, email },
      positionen: positionenPruefen(b.positionen),
      quelle: "sammellink",
    });
    await sendeMailSicher(bestellMail(aktion, bestellung));
    // Antwort ohne Bestellerdaten anderer – nur die eigene Bestellung und ihr Wert
    return ok({ bestellung, werte: bestellWerte(bestellung) }, 201);
  });
}
