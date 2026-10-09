// Bestellung der bestellenden Person über ihren Zugriffsschlüssel (Link aus der Bestätigungsmail).
// GET zeigt die Bestellung, POST bestätigt sie, PATCH ändert die Positionen, DELETE storniert (beides nur bis Bestellschluss).
// Ohne gültigen Schlüssel immer dieselbe neutrale 404.
import type { EigeneBestellung } from "@/data/api";
import { bestellungAenderbar, bestellWerte } from "@/lib/berechnungen";
import { begrenzt, fehler, jsonBody, ok, sicher } from "@/server/http";
import { bestellAenderungTeamMail, bestellMail, bestellungGeaendertMail, sendeMailSicher } from "@/server/mail";
import { oeffentlicherName, positionenPruefen } from "@/server/oeffentlich";
import { type BestellZustand, bestellungAendern, bestellungBestaetigen, bestellungStornieren, ladeBestellungPerToken } from "@/server/repo";
import type { Aktion, Bestellung } from "@/data/types";

export const runtime = "nodejs";

const NICHT_GEFUNDEN = "Diese Bestellung haben wir nicht gefunden.";

function antwort(aktion: Aktion, bestellung: Bestellung, zustand: BestellZustand): EigeneBestellung {
  return {
    aktion: { code: aktion.code, gruppenname: aktion.gruppenname, projekt: aktion.projekt, endDatum: aktion.endDatum },
    bestellung: {
      besteller: { name: bestellung.besteller.name },
      verkauftVon: verkauftVon(aktion, bestellung),
      positionen: bestellung.positionen,
      datum: bestellung.datum,
      bestaetigtAm: bestellung.bestaetigtAm,
    },
    werte: bestellWerte(bestellung),
    zustand,
    aenderbar: zustand === "bestaetigt" && bestellungAenderbar(bestellung, aktion),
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

// Ändern: dieselbe Prüfung wie beim Sammel-Link; Positionen werden ersetzt und im Änderungsprotokoll festgehalten.
export async function PATCH(req: Request, { params }: { params: Promise<{ token: string }> }) {
  return sicher(async () => {
    if (await begrenzt(req, "bestellung-aendern", 30, 10 * 60_000)) return fehler(429, "Zu viele Anfragen. Bitte später noch einmal versuchen.");
    const { token } = await params;
    const b = await jsonBody(req);
    const { bestellung, aktion, vorher } = await bestellungAendern(token, positionenPruefen(b.positionen));
    if (vorher) {
      if (bestellung.besteller.email) await sendeMailSicher(bestellungGeaendertMail(aktion, bestellung, token));
      await sendeMailSicher(bestellAenderungTeamMail(aktion, bestellung, vorher, "geaendert"));
    }
    return ok(antwort(aktion, bestellung, bestellung.status));
  });
}

// Stornieren: Status „storniert“, nichts wird gelöscht. Das Team bekommt einen Hinweis.
export async function DELETE(req: Request, { params }: { params: Promise<{ token: string }> }) {
  return sicher(async () => {
    if (await begrenzt(req, "bestellung-aendern", 30, 10 * 60_000)) return fehler(429, "Zu viele Anfragen. Bitte später noch einmal versuchen.");
    const { token } = await params;
    const { bestellung, aktion } = await bestellungStornieren(token);
    await sendeMailSicher(bestellAenderungTeamMail(aktion, bestellung, bestellung.positionen, "storniert"));
    return ok(antwort(aktion, bestellung, "storniert"));
  });
}

// Öffentlich (bestellende Person): nur „Vorname N.“ der Person, bei der bestellt wurde
function verkauftVon(aktion: Aktion, bestellung: Bestellung): string | null {
  const name = bestellung.teilnehmerId ? aktion.teilnehmer.find((t) => t.id === bestellung.teilnehmerId)?.name : undefined;
  return name ? oeffentlicherName(name) : null;
}
