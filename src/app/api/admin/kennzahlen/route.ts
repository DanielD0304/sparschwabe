// Seite „Kennzahlen“ (Paket 15): Auswertung über alle Aktionen, Filter ?von=YYYY-MM-DD&bis=YYYY-MM-DD&typ=verein|….
// Enthält Einkaufspreise und Deckungsbeitrag – nur hier und nur mit Admin-Sitzung.
import { AKTION_TYP_LABEL, type AktionTyp } from "@/data/types";
import { kennzahlen, type KennzahlenDaten } from "@/lib/kennzahlen";
import { adminPruefen, ok, sicher } from "@/server/http";
import { KALKULATION } from "@/server/kalkulation";
import { ladeAbrechnungen } from "@/server/rechnungen";
import { Ablehnung, ladeAlles } from "@/server/repo";

export const runtime = "nodejs";

const tag = (v: string | null) => {
  if (!v) return undefined;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(`${v}T12:00:00Z`))) throw new Ablehnung(400, "Bitte ein gültiges Datum angeben.");
  return v;
};

export async function GET(req: Request) {
  return sicher(async () => {
    await adminPruefen("lesen");
    const p = new URL(req.url).searchParams;
    const von = tag(p.get("von"));
    const bis = tag(p.get("bis"));
    if (von && bis && von > bis) throw new Ablehnung(400, "Der Zeitraum endet vor seinem Beginn.");
    const typRoh = p.get("typ") ?? "alle";
    const typ = typRoh in AKTION_TYP_LABEL ? (typRoh as AktionTyp) : "alle";
    const { aktionen, bestellungen, kampagnen } = await ladeAlles();
    const abrechnungen = await ladeAbrechnungen(aktionen, bestellungen, kampagnen);
    return ok<KennzahlenDaten>(kennzahlen({ aktionen, bestellungen, kampagnen, abrechnungen, kalkulation: KALKULATION, filter: { von, bis, typ } }));
  });
}
