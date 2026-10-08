// Öffentliche Sicht auf eine Aktion: nur Summen und Vornamen der Teilnehmenden – keine Bestellerdaten.
import type { OeffentlicheAktion } from "@/data/api";
import { getProdukt } from "@/data/produkte";
import type { Aktion, Bestellposition, Bestellung, Kampagne } from "@/data/types";
import { aktionKennzahlen, wegStand } from "@/lib/berechnungen";
import { Ablehnung } from "./repo";

export function oeffentlicheAktion(aktion: Aktion, bestellungen: Bestellung[], kampagnen: Kampagne[]): OeffentlicheAktion {
  const k = aktionKennzahlen(aktion, bestellungen);
  const weg = wegStand(aktion, k, kampagnen);
  return {
    aktion: {
      code: aktion.code,
      gruppenname: aktion.gruppenname,
      typ: aktion.typ,
      projekt: aktion.projekt,
      zielbetrag: aktion.zielbetrag,
      startDatum: aktion.startDatum,
      endDatum: aktion.endDatum,
      status: aktion.status,
      teilnehmer: aktion.teilnehmer,
    },
    kennzahlen: { gruppenanteil: k.gruppenanteil, artikel: k.artikel, bestellungen: k.bestellungen, fortschritt: k.fortschritt },
    kampagne: weg?.naechsteSchwelle
      ? { fehlen: weg.naechsteSchwelle.fehlen, istZiel: weg.naechsteSchwelle.istZiel, zielTitel: weg.kampagne.ziel.titel }
      : null,
  };
}

// Bestellpositionen aus dem Request prüfen: bekannte Produkte, Mengen 1–20, doppelte zusammenfassen.
export function positionenPruefen(roh: unknown): Bestellposition[] {
  if (!Array.isArray(roh) || roh.length === 0 || roh.length > 30) throw new Ablehnung(400, "Bitte mindestens einen Artikel auswählen.");
  const mengen = new Map<string, number>();
  for (const p of roh) {
    const id = typeof p?.produktId === "string" ? p.produktId : "";
    const menge = Number(p?.menge);
    if (!getProdukt(id) || !Number.isInteger(menge) || menge < 1 || menge > 20) throw new Ablehnung(400, "Ungültige Bestellposition.");
    mengen.set(id, (mengen.get(id) ?? 0) + menge);
  }
  return [...mengen].map(([produktId, menge]) => ({ produktId, menge: Math.min(menge, 40) }));
}
