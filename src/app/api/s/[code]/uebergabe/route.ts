// Eigene Übergabeliste für Teilnehmende über den persönlichen Link (?t=<Schlüssel>), Paket 13.
// Nur die Bestellungen dieser Person, Haken nur lesen, ohne E-Mail-Adressen und ohne IDs anderer.
import type { TeilnehmerUebergabe } from "@/data/api";
import { uebergabeliste, uebergabeMoeglich } from "@/lib/berechnungen";
import { fehler, ok, sicher, text } from "@/server/http";
import { oeffentlicherName } from "@/server/oeffentlich";
import { ladeAktion, ladeBestellungen } from "@/server/repo";

export const runtime = "nodejs";

export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  return sicher(async () => {
    const { code } = await params;
    const schluessel = text(new URL(req.url).searchParams.get("t"), 100);
    const geladen = await ladeAktion(code);
    const person = schluessel ? geladen?.aktion.teilnehmer.find((t) => t.schluessel === schluessel) : undefined;
    // Gleiche Antwort für unbekannte Aktion und unbekannten Schlüssel
    if (!geladen || !person) return fehler(404, "Diesen persönlichen Link gibt es nicht.");
    const { aktion } = geladen;
    const bereit = uebergabeMoeglich(aktion);
    const block = bereit ? (uebergabeliste(aktion, await ladeBestellungen(aktion.code)).bloecke.find((b) => b.teilnehmerId === person.id) ?? null) : null;
    return ok<TeilnehmerUebergabe>({
      aktion: { code: aktion.code, gruppenname: aktion.gruppenname, projekt: aktion.projekt },
      name: oeffentlicherName(person.name),
      bereit,
      bestellungen: (block?.bestellungen ?? []).map(({ id: _, ...b }) => b),
      summen: block ? { zuKassieren: block.zuKassieren, kassiert: block.kassiert, offen: block.offen, anzahl: block.anzahl, offeneUebergaben: block.offeneUebergaben } : null,
    });
  });
}
