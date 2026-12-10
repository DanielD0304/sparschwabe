// Bestellverwaltung der Kontaktperson (Dashboard): PATCH bearbeitet, DELETE storniert, POST bestätigt manuell.
// Nur mit Verwaltungslink (k im Body) oder Admin-Sitzung; Phase und Status prüft repo.ts (alles nur bis Bestellschluss).
import type { Aktion } from "@/data/types";
import { begrenzt, darfVerwalten, EMAIL, fehler, jsonBody, ok, sicher, text } from "@/server/http";
import { bestellAenderungTeamMail, bestellMail, bestellungGeaendertMail, sendeMailSicher } from "@/server/mail";
import { gleichePositionen } from "@/lib/berechnungen";
import { positionenPruefen } from "@/server/oeffentlich";
import { Ablehnung, bestellungVerwaltenAendern, bestellungVerwaltenBestaetigen, bestellungVerwaltenStornieren, ladeAktion } from "@/server/repo";

export const runtime = "nodejs";

type Params = { params: Promise<{ code: string; id: string }> };

// Gleiche Antwort für „gibt es nicht“ und „kein Zugriff“ – verrät nicht, welche Codes existieren.
async function zugriff(req: Request, { params }: Params): Promise<{ code: string; id: string; b: Record<string, unknown>; aktion: Aktion } | Response> {
  if (await begrenzt(req, "verwaltung", 120, 10 * 60_000)) return fehler(429, "Zu viele Anfragen.");
  const { code, id } = await params;
  const b = await jsonBody(req);
  const geladen = await ladeAktion(code);
  if (!geladen || !(await darfVerwalten(text(b.k, 100), geladen.token))) return fehler(404, "Aktion nicht gefunden oder Verwaltungslink ungültig.");
  return { code: geladen.aktion.code, id: text(id, 60), b, aktion: geladen.aktion };
}

export async function PATCH(req: Request, params: Params) {
  return sicher(async () => {
    const z = await zugriff(req, params);
    if (z instanceof Response) return z;
    const { b } = z;
    const teilnehmerId = text(b.teilnehmerId, 60) || null;
    let besteller: { name: string; email: string } | undefined;
    if (b.besteller && typeof b.besteller === "object") {
      const roh = b.besteller as Record<string, unknown>;
      besteller = { name: text(roh.name, 120), email: text(roh.email, 200) };
      if (besteller.name.length < 2) throw new Ablehnung(400, "Bitte den Namen der Kundin / des Kunden eintragen.");
      if (besteller.email && !EMAIL.test(besteller.email)) throw new Ablehnung(400, "Diese E-Mail-Adresse sieht nicht vollständig aus.");
    }
    const { bestellung, aktion, eintrag, zugriffsToken } = await bestellungVerwaltenAendern(z.code, z.id, {
      positionen: positionenPruefen(b.positionen),
      teilnehmerId,
      besteller,
    });
    if (eintrag) {
      const positionenGeaendert = !!eintrag.nachher && !gleichePositionen(eintrag.vorher, eintrag.nachher);
      // Sammel-Link-Bestellende bekommen ihre aktualisierte Aufstellung (wie bei eigener Änderung)
      if (positionenGeaendert && bestellung.quelle === "sammellink" && bestellung.besteller.email) {
        await sendeMailSicher(bestellungGeaendertMail(aktion, bestellung, zugriffsToken));
      }
      await sendeMailSicher(bestellAenderungTeamMail(aktion, bestellung, eintrag.vorher, "geaendert", "kontaktperson", eintrag.verkauftVon));
    }
    return ok({ bestellung });
  });
}

export async function DELETE(req: Request, params: Params) {
  return sicher(async () => {
    const z = await zugriff(req, params);
    if (z instanceof Response) return z;
    const { bestellung, aktion, warBestaetigt } = await bestellungVerwaltenStornieren(z.code, z.id);
    // Unbestätigte kannte das Team noch gar nicht – dann auch kein Hinweis.
    if (warBestaetigt) await sendeMailSicher(bestellAenderungTeamMail(aktion, bestellung, bestellung.positionen, "storniert", "kontaktperson"));
    return ok({ bestellung });
  });
}

export async function POST(req: Request, params: Params) {
  return sicher(async () => {
    const z = await zugriff(req, params);
    if (z instanceof Response) return z;
    const { bestellung, aktion } = await bestellungVerwaltenBestaetigen(z.code, z.id);
    // Wie bei der Bestätigung per Mail-Link: erst jetzt erfährt das Team von der Bestellung.
    await sendeMailSicher(bestellMail(aktion, bestellung));
    return ok({ bestellung });
  });
}
