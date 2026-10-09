// Eine Rechnung im internen Bereich (Paket 12, Rolle team).
// POST { aktion: "stellen" | "stornieren" | "senden" } · DELETE = Entwurf verwerfen. Alles landet im Protokoll.
import { PROTOTYP, rechnungsKonfig, rechnungsKonfigFehler } from "@/lib/brand";
import { protokollieren } from "@/server/adminKonten";
import { adminPruefen, jsonBody, ok, sicher } from "@/server/http";
import { rechnungMail, sendeMailSicher } from "@/server/mail";
import { rechnungDateiname, rechnungPdf } from "@/server/rechnungPdf";
import { alsVersendetMarkieren, entwurfVerwerfen, kurz, ladeRechnung, rechnungStellen, rechnungStornieren } from "@/server/rechnungen";
import { Ablehnung, ladeAktion, ladeAnsprechpartner } from "@/server/repo";

export const runtime = "nodejs";

type Params = { params: Promise<{ code: string; id: string }> };

export async function POST(req: Request, { params }: Params) {
  return sicher(async () => {
    const nutzer = await adminPruefen("team");
    const { code, id } = await params;
    const b = await jsonBody(req);

    if (b.aktion === "stellen") {
      // Im echten Betrieb nur mit vollständigen Absender-, Steuer- und Bankangaben (§ 14 UStG)
      const fehlt = rechnungsKonfigFehler(rechnungsKonfig());
      if (!PROTOTYP && fehlt.length) throw new Ablehnung(409, `In der Konfiguration fehlt noch: ${fehlt.join(", ")}.`);
      const r = await rechnungStellen(code, id);
      await protokollieren(nutzer, "rechnung_gestellt", { aktionCode: code, datensatz: r.id, details: { nummer: r.nummer, betrag: r.betrag } });
      return ok({ rechnung: kurz(r) });
    }

    if (b.aktion === "stornieren") {
      const { original, storno } = await rechnungStornieren(code, id);
      await protokollieren(nutzer, "rechnung_storniert", { aktionCode: code, datensatz: original.id, details: { nummer: original.nummer, stornoNummer: storno.nummer } });
      return ok({ rechnung: kurz(original), storno: kurz(storno) });
    }

    if (b.aktion === "senden") {
      const [r, geladen] = await Promise.all([ladeRechnung(code, id), ladeAktion(code)]);
      if (!r || !geladen) throw new Ablehnung(404, "Diese Rechnung gibt es nicht.");
      if (r.status === "entwurf" || !r.nummer) throw new Ablehnung(409, "Ein Entwurf wird nicht versendet. Bitte die Rechnung zuerst stellen.");
      const { aktion, token } = geladen;
      if (!aktion.kontakt.email || aktion.anonymisiertAm) throw new Ablehnung(409, "Für diese Aktion ist keine E-Mail-Adresse der Kontaktperson mehr gespeichert.");
      const pdf = { dateiname: rechnungDateiname(r), inhalt: await rechnungPdf(r) };
      const daten = { art: r.art, nummer: r.nummer, betrag: r.betrag, faelligAm: r.faelligAm, bank: r.inhalt.bank };
      const mail = rechnungMail(aktion, token, daten, pdf, await ladeAnsprechpartner(aktion));
      if ((await sendeMailSicher(mail)) === "fehler") throw new Ablehnung(502, "Die Mail konnte nicht versendet werden. Bitte später noch einmal versuchen.");
      await alsVersendetMarkieren(r.id);
      await protokollieren(nutzer, "rechnung_versendet", { aktionCode: code, datensatz: r.id, details: { nummer: r.nummer, betrag: r.betrag } });
      return ok({ ok: true });
    }

    throw new Ablehnung(400, "Ungültige Anfrage.");
  });
}

export async function DELETE(_req: Request, { params }: Params) {
  return sicher(async () => {
    const nutzer = await adminPruefen("team");
    const { code, id } = await params;
    const r = await ladeRechnung(code, id);
    if (!r || !(await entwurfVerwerfen(code, id))) throw new Ablehnung(409, "Verwerfen lassen sich nur Entwürfe.");
    await protokollieren(nutzer, "rechnung_entwurf_verworfen", { aktionCode: code, datensatz: id, details: { betrag: r.betrag } });
    return ok({ ok: true });
  });
}
