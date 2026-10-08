// Haustür-Bestellung eintragen (Dashboard der Gruppe).
import { begrenzt, darfVerwalten, EMAIL, fehler, jsonBody, ok, sicher, text } from "@/server/http";
import { bestellMail, sendeMailSicher } from "@/server/mail";
import { positionenPruefen } from "@/server/oeffentlich";
import { Ablehnung, bestellungSpeichern, ladeAktion } from "@/server/repo";

export const runtime = "nodejs";

export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  return sicher(async () => {
    if (await begrenzt(req, "haustuer", 120, 10 * 60_000)) return fehler(429, "Zu viele Anfragen.");
    const { code } = await params;
    const b = await jsonBody(req);
    const geladen = await ladeAktion(code);
    if (!geladen || !(await darfVerwalten(text(b.k, 100), geladen.token))) return fehler(404, "Aktion nicht gefunden oder Verwaltungslink ungültig.");

    const name = text(b.name, 120);
    const email = text(b.email, 200);
    const teilnehmerId = text(b.teilnehmerId, 60);
    if (!teilnehmerId) throw new Ablehnung(400, "Wer hat verkauft?");
    if (name.length < 2) throw new Ablehnung(400, "Bitte den Namen der Kundin / des Kunden eintragen.");
    if (email && !EMAIL.test(email)) throw new Ablehnung(400, "Diese E-Mail-Adresse sieht nicht vollständig aus.");

    const { bestellung, aktion } = await bestellungSpeichern({
      code,
      teilnehmerId,
      besteller: { name, email },
      positionen: positionenPruefen(b.positionen),
      quelle: "haustuer",
    });
    await sendeMailSicher(bestellMail(aktion, bestellung));
    return ok({ bestellung }, 201);
  });
}
