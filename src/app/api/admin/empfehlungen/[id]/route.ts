// Prämie als ausgezahlt vermerken oder Vermerk zurücknehmen (Rolle team). Ausgezahlt wird bar oder per Überweisung
// außerhalb der Website. Body: { ausgezahlt: { datum: "YYYY-MM-DD", art: "bar" | "ueberweisung" } | null }
import type { ZahlungsArt } from "@/data/types";
import { protokollieren } from "@/server/adminKonten";
import { praemieAuszahlungSetzen } from "@/server/empfehlungen";
import { adminPruefen, jsonBody, ok, sicher, text } from "@/server/http";
import { Ablehnung } from "@/server/repo";

export const runtime = "nodejs";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return sicher(async () => {
    const nutzer = await adminPruefen("team");
    const { id } = await params;
    const b = await jsonBody(req);
    if (!("ausgezahlt" in b)) throw new Ablehnung(400, "Ungültige Anfrage.");
    const roh = b.ausgezahlt as Record<string, unknown> | null;
    const auszahlung = roh && typeof roh === "object" ? { datum: text(roh.datum, 10), art: text(roh.art, 20) as ZahlungsArt } : null;
    const { praemie, vorher } = await praemieAuszahlungSetzen(id, auszahlung, nutzer);
    if (praemie.status === "ausgezahlt" && (vorher.ausgezahltAm !== praemie.ausgezahltAm || vorher.auszahlungArt !== praemie.auszahlungArt)) {
      await protokollieren(nutzer, "praemie_ausgezahlt", { aktionCode: praemie.aktionCode, datensatz: praemie.id, details: { betrag: praemie.betrag, art: praemie.auszahlungArt, datum: praemie.ausgezahltAm } });
    } else if (praemie.status === "offen" && vorher.status === "ausgezahlt") {
      await protokollieren(nutzer, "praemie_auszahlung_zurueckgenommen", { aktionCode: praemie.aktionCode, datensatz: praemie.id, details: { betrag: praemie.betrag } });
    }
    return ok({ praemie });
  });
}
