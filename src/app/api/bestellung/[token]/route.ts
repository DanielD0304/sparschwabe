// Bestellung der bestellenden Person über ihren Zugriffsschlüssel (Link aus der Bestätigungsmail).
// GET zeigt die Bestellung, POST bestätigt sie. Ohne gültigen Schlüssel immer dieselbe neutrale 404.
import type { EigeneBestellung } from "@/data/api";
import { bestellWerte } from "@/lib/berechnungen";
import { begrenzt, fehler, ok, sicher } from "@/server/http";
import { bestellMail, sendeMailSicher } from "@/server/mail";
import { type BestellZustand, bestellungBestaetigen, ladeBestellungPerToken } from "@/server/repo";
import type { Aktion, Bestellung } from "@/data/types";

export const runtime = "nodejs";

const NICHT_GEFUNDEN = "Diese Bestellung haben wir nicht gefunden.";

function antwort(aktion: Aktion, bestellung: Bestellung, zustand: BestellZustand): EigeneBestellung {
  return {
    aktion: { code: aktion.code, gruppenname: aktion.gruppenname, projekt: aktion.projekt, endDatum: aktion.endDatum },
    bestellung: {
      besteller: { name: bestellung.besteller.name },
      verkauftVon: bestellung.teilnehmerId ? (aktion.teilnehmer.find((t) => t.id === bestellung.teilnehmerId)?.name ?? null) : null,
      positionen: bestellung.positionen,
      datum: bestellung.datum,
      bestaetigtAm: bestellung.bestaetigtAm,
    },
    werte: bestellWerte(bestellung),
    zustand,
  };
}

export async function GET(req: Request, { params }: { params: Promise<{ token: string }> }) {
  return sicher(async () => {
    if (await begrenzt(req, "bestellung-lesen", 60, 10 * 60_000)) return fehler(429, "Zu viele Anfragen. Bitte später noch einmal versuchen.");
    const { token } = await params;
    const gefunden = await ladeBestellungPerToken(token);
    if (!gefunden) return fehler(404, NICHT_GEFUNDEN);
    return ok(antwort(gefunden.aktion, gefunden.bestellung, gefunden.zustand));
  });
}

export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  return sicher(async () => {
    if (await begrenzt(req, "bestellung-bestaetigen", 30, 10 * 60_000)) return fehler(429, "Zu viele Anfragen. Bitte später noch einmal versuchen.");
    const { token } = await params;
    const { bestellung, aktion, neu } = await bestellungBestaetigen(token);
    // Erst jetzt erfährt das Team von der Bestellung – und nur einmal, auch bei mehrfachem Klick.
    if (neu) await sendeMailSicher(bestellMail(aktion, bestellung));
    return ok(antwort(aktion, bestellung, "bestaetigt"));
  });
}
