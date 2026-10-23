// Start-Assistent im Dashboard (Paket 14): Checkliste für die ersten Tage einer Aktion.
// Manche Schritte hakt die Kontaktperson selbst ab (gespeichert in aktionen.start_haken), andere ergeben sich aus den Daten.
import { START_ASSISTENT_TAGE } from "@/lib/brand";
import { aktionStatus, bestellungZaehlt } from "@/lib/berechnungen";
import { START_SCHRITTE, type Aktion, type AktionStatus, type Bestellung, type StartSchritt } from "@/data/types";

// „von Hand“: nur die Kontaktperson weiß, ob es passiert ist. „automatisch“: hakt sich selbst ab, sobald die Daten es zeigen.
// „beides“: von Hand abhakbar, aber auch automatisch erledigt (z. B. Mitmachen-Link, sobald sich jemand eingetragen hat).
const ART: Record<StartSchritt, "von Hand" | "automatisch" | "beides"> = {
  team: "von Hand",
  mitmachen: "beides",
  ersteBestellung: "automatisch",
  sammellink: "beides",
  lieferadresse: "automatisch",
};

export const startSchrittAbhakbar = (s: StartSchritt) => ART[s] !== "automatisch";

// Der Assistent erscheint nur, solange noch gesammelt wird.
export const START_ASSISTENT_STATUS: readonly AktionStatus[] = ["vorbereitung", "laufend", "pausiert"];

export type StartSchrittStand = {
  id: StartSchritt;
  erledigt: boolean;
  automatisch: boolean; // erledigt, weil die Daten es zeigen (Haken lässt sich dann nicht entfernen)
  abhakbar: boolean;
};

export type StartAssistent = {
  schritte: StartSchrittStand[];
  erledigt: number;
  gesamt: number;
  aenderbar: boolean; // nur über den Verwaltungslink; über eine Admin-Sitzung ohne Link nur lesen
};

type AktionStart = Pick<Aktion, "status" | "startDatum" | "endDatum" | "teilnehmer" | "lieferadresse" | "startHaken">;

function automatischErledigt(s: StartSchritt, aktion: AktionStart, bestellungen: Pick<Bestellung, "status" | "quelle" | "teilnehmerId">[]): boolean {
  const zaehlend = bestellungen.filter(bestellungZaehlt);
  switch (s) {
    case "mitmachen":
      return aktion.teilnehmer.length > 0;
    case "ersteBestellung":
      return zaehlend.length > 0;
    case "sammellink":
      // erste Online-Bestellung über einen persönlichen Link (die Schritt-ID stammt noch aus der Zeit des Sammel-Links)
      return zaehlend.some((b) => b.quelle === "sammellink");
    case "lieferadresse":
      return !!aktion.lieferadresse;
    default:
      return false;
  }
}

export function startCheckliste(
  aktion: AktionStart,
  bestellungen: Pick<Bestellung, "status" | "quelle" | "teilnehmerId">[],
  aenderbar = false,
): StartAssistent {
  const haken = aktion.startHaken ?? {};
  const schritte = START_SCHRITTE.map((id): StartSchrittStand => {
    const automatisch = ART[id] !== "von Hand" && automatischErledigt(id, aktion, bestellungen);
    const vonHand = startSchrittAbhakbar(id) && !!haken[id];
    return { id, erledigt: automatisch || vonHand, automatisch, abhakbar: startSchrittAbhakbar(id) && !automatisch };
  });
  const erledigt = schritte.filter((s) => s.erledigt).length;
  return { schritte, erledigt, gesamt: schritte.length, aenderbar };
}

// Sichtbar, solange gesammelt wird und die Aktion jung ist (vor dem Start oder in den ersten Tagen) oder noch etwas fehlt.
export function startAssistentZeigen(aktion: AktionStart, liste: StartAssistent, jetzt = Date.now()): boolean {
  if (!START_ASSISTENT_STATUS.includes(aktionStatus(aktion, jetzt))) return false;
  const jung = jetzt < new Date(aktion.startDatum).getTime() + START_ASSISTENT_TAGE * 86_400_000;
  return jung || liste.erledigt < liste.gesamt;
}
