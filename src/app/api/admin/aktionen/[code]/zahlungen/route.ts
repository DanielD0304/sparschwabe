// Zahlungseingang vermerken (Paket 12, Rolle team): { betrag, datum: "YYYY-MM-DD", art: "bar" | "ueberweisung", notiz }.
// Antwort „vorschlagBezahlt“: Der Rechnungsbetrag ist gedeckt – das Team kann die Aktion auf „bezahlt“ setzen (bestätigt selbst).
import { aktionStatus } from "@/lib/berechnungen";
import { protokollieren } from "@/server/adminKonten";
import { adminPruefen, jsonBody, ok, sicher } from "@/server/http";
import { ladeAbrechnung, zahlungVermerken } from "@/server/rechnungen";
import { Ablehnung, ladeAktion, ladeBestellungen, ladeKampagnen } from "@/server/repo";

export const runtime = "nodejs";

export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  return sicher(async () => {
    const nutzer = await adminPruefen("team");
    const { code } = await params;
    const b = await jsonBody(req);
    const zahlung = await zahlungVermerken(code, { betrag: b.betrag, datum: b.datum, art: b.art, notiz: b.notiz }, nutzer);
    // Die Notiz kann Namen enthalten – im Protokoll stehen nur Betrag, Art und Datum
    await protokollieren(nutzer, "zahlung_vermerkt", { aktionCode: code, datensatz: zahlung.id, details: { betrag: zahlung.betrag, art: zahlung.art, datum: zahlung.datum } });
    const geladen = await ladeAktion(code);
    if (!geladen) throw new Ablehnung(404, "Diese Aktion gibt es nicht.");
    const [bestellungen, kampagnen] = await Promise.all([ladeBestellungen(code), ladeKampagnen()]);
    const { stand, vorlaeufig } = await ladeAbrechnung(geladen.aktion, bestellungen, kampagnen);
    const vorschlagBezahlt = !vorlaeufig && stand.gedeckt && aktionStatus(geladen.aktion) === "geliefert";
    return ok({ zahlung, stand, vorschlagBezahlt }, 201);
  });
}
