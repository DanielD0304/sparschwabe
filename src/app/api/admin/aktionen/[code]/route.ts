// Eine Aktion im internen Bereich (Paket 10). GET: Detailseite (alle Rollen). PATCH: genau eine Änderung je Aufruf (Rolle team):
// { status } · { verlaengernTage } · { liefertermin: "YYYY-MM-DD" | null } · { ansprechpartnerId: string | null }
// · { lieferadresse: { strasse, zusatz, plz, ort } } (Paket 11)
// · { rechnungsempfaenger: { name, ansprechperson, adresse } | null } (Paket 12).
// Statuswechsel, Verlängerung und Liefertermin gehen per Mail an die Kontaktperson; alles landet im Protokoll.
import { darf } from "@/data/admin";
import type { AdminAktionDaten } from "@/data/api";
import { AKTION_STATUS, type Aktion, type AktionStatus } from "@/data/types";
import { rechnungsKonfig, rechnungsKonfigFehler } from "@/lib/brand";
import { protokollieren, protokollLaden, teamKurz } from "@/server/adminKonten";
import { adminPruefen, jsonBody, ok, sicher } from "@/server/http";
import { aktionAblaufMail, praemieTeamMail, praemieVerdientMail, sendeMailSicher, type AblaufAenderung } from "@/server/mail";
import {
  Ablehnung,
  ansprechpartnerSetzen,
  bestellschlussVerlaengern,
  ladeAktion,
  ladeAnsprechpartner,
  ladeBestellungen,
  ladeKampagnen,
  ladeNotizen,
  lieferadresseSetzen,
  lieferterminSetzen,
  rechnungsempfaengerSetzen,
  statusSetzen,
} from "@/server/repo";
import { abrechnungBerechnen, kurz, ladeRechnungen, ladeZahlungen } from "@/server/rechnungen";

export const runtime = "nodejs";

export async function GET(_req: Request, { params }: { params: Promise<{ code: string }> }) {
  return sicher(async () => {
    const nutzer = await adminPruefen("lesen");
    const { code } = await params;
    const geladen = await ladeAktion(code);
    if (!geladen) throw new Ablehnung(404, "Diese Aktion gibt es nicht.");
    const [bestellungen, kampagnen, notizen, protokoll, team, rechnungen, zahlungen] = await Promise.all([
      ladeBestellungen(code),
      ladeKampagnen(),
      ladeNotizen(code),
      protokollLaden({ aktionCode: geladen.aktion.code }),
      teamKurz(),
      ladeRechnungen(code),
      ladeZahlungen(code),
    ]);
    // „nur_lesen“ bekommt keinen Verwaltungslink – damit ließe sich im Dashboard ändern
    const verwaltungsToken = darf(nutzer.rolle, "team") ? geladen.token : "";
    return ok<AdminAktionDaten>({
      aktion: { ...geladen.aktion, verwaltungsToken },
      bestellungen,
      kampagnen,
      notizen,
      protokoll: protokoll.eintraege,
      team,
      abrechnung: abrechnungBerechnen(geladen.aktion, bestellungen, kampagnen, rechnungen, zahlungen),
      rechnungen: rechnungen.map(kurz),
      zahlungen,
      rechnungKonfigFehler: rechnungsKonfigFehler(rechnungsKonfig()),
    });
  });
}

// Welche Statuswechsel die Kontaktperson per Mail erfahren (Korrekturen zurück nicht).
function mailZumStatus(vorher: AktionStatus, nachher: AktionStatus): AblaufAenderung | null {
  if (nachher === "pausiert" || nachher === "storniert") return { art: nachher };
  if (vorher === "pausiert") return { art: "fortgesetzt" };
  if (vorher === "bestellschluss" && nachher === "eingekauft") return { art: "eingekauft" };
  if (vorher === "eingekauft" && nachher === "geliefert") return { art: "geliefert" };
  return null;
}

async function kontaktpersonInformieren(aktion: Aktion, token: string, aenderung: AblaufAenderung) {
  if (!aktion.kontakt.email || aktion.anonymisiertAm) return;
  await sendeMailSicher(aktionAblaufMail(aktion, token, aenderung, await ladeAnsprechpartner(aktion)));
}

export async function PATCH(req: Request, { params }: { params: Promise<{ code: string }> }) {
  return sicher(async () => {
    const nutzer = await adminPruefen("team");
    const { code } = await params;
    const b = await jsonBody(req);

    if ("status" in b) {
      if (!AKTION_STATUS.includes(b.status as AktionStatus)) throw new Ablehnung(400, "Ungültiger Status.");
      const { aktion, token, vorher, nachher, praemie } = await statusSetzen(code, b.status as AktionStatus);
      if (vorher !== nachher) {
        await protokollieren(nutzer, "status_geaendert", { aktionCode: aktion.code, details: { von: vorher, nach: nachher } });
        const mail = mailZumStatus(vorher, nachher);
        if (mail) await kontaktpersonInformieren(aktion, token, mail);
      }
      // Empfehlungsprogramm: Prämie ist mit dem Abschluss entstanden – werbende Person und Team informieren
      if (praemie) await Promise.all([sendeMailSicher(praemieVerdientMail(aktion, praemie)), sendeMailSicher(praemieTeamMail(aktion, praemie))]);
      return ok({ ok: true });
    }

    if ("verlaengernTage" in b) {
      const { aktion, token, vorher } = await bestellschlussVerlaengern(code, Number(b.verlaengernTage));
      await protokollieren(nutzer, "bestellschluss_verlaengert", { aktionCode: aktion.code, details: { von: vorher, nach: aktion.endDatum, tage: Number(b.verlaengernTage) } });
      await kontaktpersonInformieren(aktion, token, { art: "verlaengert", vorher });
      return ok({ ok: true });
    }

    if ("liefertermin" in b) {
      const termin = b.liefertermin === null || b.liefertermin === "" ? null : typeof b.liefertermin === "string" ? b.liefertermin : "";
      const { aktion, token, vorher } = await lieferterminSetzen(code, termin);
      if (vorher !== termin) {
        await protokollieren(nutzer, "liefertermin_gesetzt", { aktionCode: aktion.code, details: { von: vorher, nach: termin } });
        await kontaktpersonInformieren(aktion, token, { art: "liefertermin", vorher });
      }
      return ok({ ok: true });
    }

    if ("ansprechpartnerId" in b) {
      const id = typeof b.ansprechpartnerId === "string" && b.ansprechpartnerId ? b.ansprechpartnerId : null;
      const { aktion, vorher, name } = await ansprechpartnerSetzen(code, id);
      if (vorher !== id) await protokollieren(nutzer, "ansprechpartner_gesetzt", { aktionCode: aktion.code, datensatz: id ?? undefined, details: { name } });
      return ok({ ok: true });
    }

    if ("lieferadresse" in b) {
      const { aktion, vorher } = await lieferadresseSetzen(code, b.lieferadresse, "team");
      if (JSON.stringify(vorher) !== JSON.stringify(aktion.lieferadresse ?? null)) {
        await protokollieren(nutzer, "lieferadresse_gesetzt", { aktionCode: aktion.code, details: { vorher: !!vorher } });
      }
      return ok({ ok: true });
    }

    if ("rechnungsempfaenger" in b) {
      const { aktion, vorher } = await rechnungsempfaengerSetzen(code, b.rechnungsempfaenger);
      if (JSON.stringify(vorher) !== JSON.stringify(aktion.rechnungsempfaenger ?? null)) {
        await protokollieren(nutzer, "rechnungsempfaenger_gesetzt", { aktionCode: aktion.code, details: { empfaenger: !!aktion.rechnungsempfaenger } });
      }
      return ok({ ok: true });
    }

    throw new Ablehnung(400, "Ungültige Anfrage.");
  });
}
