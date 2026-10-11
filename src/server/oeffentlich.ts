// Öffentliche Sicht auf eine Aktion: nur Summen und die Zahl der Teilnehmenden – keine Bestellerdaten, keine IDs.
import type { OeffentlicheAktion } from "@/data/api";
import { getProdukt } from "@/data/produkte";
import type { Aktion, Bestellposition, Bestellung, Kampagne } from "@/data/types";
import { aktionKennzahlen, wegStand } from "@/lib/berechnungen";
import { kurzName } from "@/lib/utils";
import { Ablehnung, ladeAktion, ladeBestellungen, ladeKampagnen } from "./repo";

// „schluessel“ aus dem persönlichen Link: liefert nur den gekürzten Namen dieser einen Person zurück.
export function oeffentlicheAktion(aktion: Aktion, bestellungen: Bestellung[], kampagnen: Kampagne[], schluessel?: string | null): OeffentlicheAktion {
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
      liefertermin: aktion.liefertermin ?? null,
      teilnehmerAnzahl: aktion.teilnehmer.length,
    },
    kennzahlen: { gruppenanteil: k.gruppenanteil, artikel: k.artikel, bestellungen: k.bestellungen, fortschritt: k.fortschritt },
    kampagne: weg?.naechsteSchwelle
      ? { fehlen: weg.naechsteSchwelle.fehlen, istZiel: weg.naechsteSchwelle.istZiel, zielTitel: weg.kampagne.ziel.titel }
      : null,
    persoenlich: oeffentlicherTeilnehmer(aktion, schluessel),
  };
}

// Für API (/api/s/CODE) und die vorgerenderte Sammel-Link-Seite; null = Aktion gibt es nicht.
export async function ladeOeffentlicheAktion(code: string, schluessel?: string | null): Promise<OeffentlicheAktion | null> {
  const geladen = await ladeAktion(code);
  if (!geladen) return null;
  const [bestellungen, kampagnen] = await Promise.all([ladeBestellungen(code), ladeKampagnen()]);
  return oeffentlicheAktion(geladen.aktion, bestellungen, kampagnen, schluessel);
}

export function oeffentlicherTeilnehmer(aktion: Aktion, schluessel?: string | null): { name: string } | null {
  const t = schluessel ? aktion.teilnehmer.find((x) => x.schluessel === schluessel) : undefined;
  return t ? { name: oeffentlicherName(t.name) } : null;
}

// Auch Namen aus der Zeit vor Paket 06 (evtl. voller Nachname) öffentlich nur als „Vorname N.“
export const oeffentlicherName = (name: string) => kurzName(name) ?? name.split(/\s+/)[0];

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
