"use client";

import Link from "next/link";
import { useState } from "react";
import { Feld, Select } from "@/components/ui/form";
import { Badge } from "@/components/ui/misc";
import { Fehlerzustand, Leerzustand, Ladezustand } from "@/components/ui/zustaende";
import { PROTOKOLL_LABEL, type ProtokollAktion, type ProtokollDaten, type ProtokollEintrag, ROLLE_LABEL, type AdminRolle } from "@/data/admin";
import { useApi } from "@/lib/useApi";
import { datumZeit } from "@/lib/utils";

const STATUS_LABEL: Record<string, string> = { vorbereitung: "Vorbereitung", laufend: "laufend", abgeschlossen: "abgeschlossen" };

// Kurzer, lesbarer Text zu den Details eines Eintrags; Unbekanntes als JSON.
function detailText(e: ProtokollEintrag): string {
  const d = e.details as Record<string, unknown>;
  const wechsel = (v: unknown, label: (x: unknown) => string = String) => {
    const w = v as { von: unknown; nach: unknown };
    return `${label(w.von)} → ${label(w.nach)}`;
  };
  switch (e.aktion) {
    case "status_geaendert":
      return wechsel(d, (x) => STATUS_LABEL[String(x)] ?? String(x));
    case "nutzer_angelegt":
      return `${d.name} (${ROLLE_LABEL[d.rolle as AdminRolle] ?? d.rolle})`;
    case "nutzer_geaendert": {
      const teile = [String(d.name)];
      if (d.rolle) teile.push(`Rolle ${wechsel(d.rolle, (x) => ROLLE_LABEL[x as AdminRolle] ?? String(x))}`);
      if (d.aktiv) teile.push((d.aktiv as { nach: boolean }).nach ? "aktiviert" : "deaktiviert");
      if (typeof d.name === "object" && d.name) teile[0] = `Name ${wechsel(d.name)}`;
      return teile.join(" · ");
    }
    case "kampagne_gespeichert":
    case "kampagne_geloescht":
      return String(d.name ?? "");
    case "kampagne_umgeschaltet":
      return `${d.name} ${d.aktiv ? "aktiviert" : "pausiert"}`;
    case "sitzungen_beendet":
      return `${d.beendet} Sitzung(en)`;
    case "bestellungen_aufgeraeumt":
      return `${d.geloescht} gelöscht`;
    case "angemeldet":
    case "demo_zurueckgesetzt":
      return "";
    default:
      return Object.keys(d).length ? Object.entries(d).map(([k, v]) => `${k}: ${typeof v === "object" ? JSON.stringify(v) : v}`).join(", ") : "";
  }
}

export default function ProtokollPage() {
  const [aktion, setAktion] = useState("");
  const [nutzer, setNutzer] = useState("");
  const query = new URLSearchParams({ ...(aktion && { aktion }), ...(nutzer && { nutzer }) }).toString();
  const { daten, fehler, laedt } = useApi<ProtokollDaten>(`/api/admin/protokoll${query ? `?${query}` : ""}`, { intervall: 30_000 });

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
      <h1 className="text-3xl font-bold sm:text-4xl">Protokoll</h1>
      <p className="mt-1 max-w-2xl text-ink-muted">Wer hat wann was im internen Bereich geändert. Neueste Einträge zuerst.</p>

      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:max-w-2xl">
        <Feld id="filter-aktion" label="Aktion">
          <Select value={aktion} onChange={(e) => setAktion(e.target.value)}>
            <option value="">Alle</option>
            {(Object.keys(PROTOKOLL_LABEL) as ProtokollAktion[]).map((a) => <option key={a} value={a}>{PROTOKOLL_LABEL[a]}</option>)}
          </Select>
        </Feld>
        <Feld id="filter-nutzer" label="Person">
          <Select value={nutzer} onChange={(e) => setNutzer(e.target.value)}>
            <option value="">Alle</option>
            {daten?.nutzer.map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}
          </Select>
        </Feld>
      </div>

      {!daten ? (
        laedt ? <Ladezustand className="mt-6" zeilen={5} /> : <Fehlerzustand className="mt-6" titel="Protokoll konnte nicht geladen werden" text={fehler?.text} />
      ) : daten.eintraege.length === 0 ? (
        <Leerzustand className="mt-6" titel="Keine Einträge" text={query ? "Für diesen Filter gibt es keine Einträge." : "Sobald jemand im internen Bereich etwas ändert, steht es hier."} />
      ) : (
        <>
          <div className="mt-6 overflow-x-auto rounded-xl border border-line bg-surface">
            <table className="w-full min-w-[46rem] text-left text-[15px]">
              <caption className="sr-only">Änderungsprotokoll des internen Bereichs</caption>
              <thead className="border-b border-line bg-sand/60 text-sm">
                <tr>
                  <th scope="col" className="p-3">Zeitpunkt</th>
                  <th scope="col" className="p-3">Person</th>
                  <th scope="col" className="p-3">Aktion</th>
                  <th scope="col" className="p-3">Betrifft</th>
                  <th scope="col" className="p-3">Details</th>
                </tr>
              </thead>
              <tbody>
                {daten.eintraege.map((e) => (
                  <tr key={e.id} className="border-b border-line align-top last:border-0">
                    <td className="tabular whitespace-nowrap p-3 text-sm text-ink-muted">{datumZeit(e.zeitpunkt)}</td>
                    <td className="p-3 font-semibold">{e.nutzerName}</td>
                    <td className="p-3"><Badge>{PROTOKOLL_LABEL[e.aktion] ?? e.aktion}</Badge></td>
                    <td className="p-3 text-sm">
                      {e.aktionCode ? <Link href={`/aktion/${e.aktionCode}`} className="tabular font-semibold text-primary hover:underline">{e.aktionCode}</Link> : e.datensatz ? <span className="tabular text-ink-muted">{e.datensatz}</span> : "–"}
                    </td>
                    <td className="p-3 text-sm text-ink-muted">{detailText(e)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {daten.begrenzt && <p className="mt-3 text-sm text-ink-muted">Es werden die neuesten {daten.eintraege.length} Einträge gezeigt. Ältere über den Filter eingrenzen.</p>}
        </>
      )}
    </div>
  );
}
