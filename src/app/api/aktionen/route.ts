// Neue Aktion anlegen. Antwort enthält den Verwaltungslink (Token) – den bekommt nur, wer die Aktion anlegt.
import { randomBytes } from "node:crypto";
import type { AktionTyp } from "@/data/types";
import { lieferadressePruefen } from "@/lib/lieferadresse";
import { rechnungsempfaengerPruefen } from "@/lib/rechnungsempfaenger";
import { neuerCode } from "@/lib/utils";
import { aktionAngelegtMail, neueAktionTeamMail, sendeMailSicher } from "@/server/mail";
import { Ablehnung, aktionAnlegen } from "@/server/repo";
import { begrenzt, botPruefung, EMAIL, fehler, jsonBody, ok, sicher, text } from "@/server/http";

export const runtime = "nodejs";

const TYPEN: AktionTyp[] = ["verein", "schulklasse", "abschlussjahrgang"];

export async function POST(req: Request) {
  return sicher(async () => {
    if (await begrenzt(req, "aktion", 10, 60 * 60_000)) return fehler(429, "Zu viele neue Aktionen. Bitte später noch einmal versuchen.");
    const b = await jsonBody(req);
    const kontakt = (b.kontakt ?? {}) as Record<string, unknown>;
    // Lieferadresse ist beim Anlegen freiwillig (Pflicht erst bis zum Bestellschluss)
    const lieferadresse = lieferadressePruefen(b.lieferadresse);
    if (lieferadresse.fehler) throw new Ablehnung(400, lieferadresse.fehler);
    // Abweichender Rechnungsempfänger (Paket 12), ebenfalls freiwillig
    const rechnung = rechnungsempfaengerPruefen(b.rechnungsempfaenger);
    if (rechnung.fehler) throw new Ablehnung(400, rechnung.fehler);
    const daten = {
      gruppenname: text(b.gruppenname, 120),
      typ: b.typ as AktionTyp,
      plz: text(b.plz, 5),
      projekt: text(b.projekt, 160),
      zielbetrag: Math.round(Number(b.zielbetrag)),
      teilnehmerGeplant: Math.round(Number(b.teilnehmerGeplant)),
      startDatum: new Date(text(b.startDatum, 40)),
      kontakt: { name: text(kontakt.name, 120), email: text(kontakt.email, 200), telefon: text(kontakt.telefon, 40) },
      // Pflicht-Checkboxen: Zeitpunkt der Bestätigung wird an der Aktion gespeichert
      volljaehrigBestaetigtAm: b.volljaehrig === true ? new Date() : null,
      schulleitungBestaetigtAm: b.typ !== "verein" && b.schulleitung === true ? new Date() : null,
      lieferadresse: lieferadresse.adresse,
      rechnungsempfaenger: rechnung.empfaenger,
      // Empfehlungsprogramm: unbekannte oder unpassende Codes verhindern das Anlegen nicht (siehe aktionAnlegen)
      empfehlungscode: text(b.empfehlungscode, 20),
    };
    if (daten.gruppenname.length < 3 || !TYPEN.includes(daten.typ) || !/^\d{5}$/.test(daten.plz) || daten.projekt.length < 3) {
      throw new Ablehnung(400, "Bitte Gruppe, Typ, Postleitzahl und Projekt vollständig angeben.");
    }
    if (!(daten.zielbetrag >= 100 && daten.zielbetrag <= 100_000)) throw new Ablehnung(400, "Zielbetrag zwischen 100 € und 100.000 €.");
    if (!(daten.teilnehmerGeplant >= 3 && daten.teilnehmerGeplant <= 250)) throw new Ablehnung(400, "Teilnehmende zwischen 3 und 250.");
    const heute = new Date();
    heute.setHours(0, 0, 0, 0);
    if (Number.isNaN(daten.startDatum.getTime()) || daten.startDatum < heute) throw new Ablehnung(400, "Der Start kann nicht in der Vergangenheit liegen.");
    if (daten.kontakt.name.length < 2 || !EMAIL.test(daten.kontakt.email) || daten.kontakt.telefon.replace(/\D/g, "").length < 6) {
      throw new Ablehnung(400, "Bitte Name, E-Mail und Telefon der Kontaktperson angeben.");
    }
    if (!daten.volljaehrigBestaetigtAm) throw new Ablehnung(400, "Bitte bestätige, dass du volljährig und Kontaktperson dieser Aktion bist.");
    if (daten.typ !== "verein" && !daten.schulleitungBestaetigtAm) throw new Ablehnung(400, "Bitte bestätige, dass die Schulleitung informiert und einverstanden ist.");
    // Startet heute → ab sofort laufend
    if (daten.startDatum.toDateString() === new Date().toDateString()) daten.startDatum = new Date();

    // still ablehnen: Antwort sieht aus wie eine neue Aktion, angelegt und gemailt wird nichts
    if (botPruefung(b, "aktion")) return ok({ code: neuerCode(new Set(), daten.gruppenname), token: randomBytes(18).toString("base64url") }, 201);
    const { aktion, token } = await aktionAnlegen(daten);
    await Promise.all([sendeMailSicher(aktionAngelegtMail(aktion, token)), sendeMailSicher(neueAktionTeamMail(aktion))]);
    return ok({ code: aktion.code, token }, 201);
  });
}
