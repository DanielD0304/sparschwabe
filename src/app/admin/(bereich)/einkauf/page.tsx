"use client";

import { Download, Printer } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Feld, Input } from "@/components/ui/form";
import { Badge, Card } from "@/components/ui/misc";
import { Fehlerzustand, Leerzustand, Ladezustand } from "@/components/ui/zustaende";
import type { AdminDaten } from "@/data/api";
import { aktionStatus, einkaufsliste, fuerEinkauf, STATUS_LABEL, STATUS_TON } from "@/lib/berechnungen";
import { csvHerunterladen, einkaufslisteAlsCsv } from "@/lib/csv";
import { useApi } from "@/lib/useApi";
import { useSeitentitel } from "@/lib/useSeitentitel";
import { datum, datumZeit, zahl } from "@/lib/utils";

// Sammel-Einkaufsliste (Paket 11): alle Aktionen mit Bestellschluss (optional nach Zeitraum), Summe je Produkt,
// aufgeteilt nach Aktion. Nur bestätigte Bestellungen – die API liefert ohnehin keine anderen.
export default function EinkaufPage() {
  const { daten, fehler, laedt, neuLaden } = useApi<AdminDaten>("/api/admin/daten");
  const [von, setVon] = useState("");
  const [bis, setBis] = useState("");
  const [mitEingekauft, setMitEingekauft] = useState(false);
  const [abgewaehlt, setAbgewaehlt] = useState<Set<string>>(new Set());
  useSeitentitel("Einkauf");

  const kandidaten = useMemo(
    () => (daten?.aktionen ?? []).filter((a) => fuerEinkauf(a, { von, bis, mitEingekauft })).sort((a, b) => a.endDatum.localeCompare(b.endDatum)),
    [daten, von, bis, mitEingekauft],
  );
  const gewaehlt = kandidaten.filter((a) => !abgewaehlt.has(a.code));
  const liste = einkaufsliste(gewaehlt.map((aktion) => ({ aktion, bestellungen: (daten?.bestellungen ?? []).filter((b) => b.aktionCode === aktion.code) })));

  if (!daten) {
    if (laedt) return <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6"><Ladezustand zeilen={5} /></div>;
    return (
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <Fehlerzustand titel="Daten konnten nicht geladen werden" text={fehler?.text} aktion={<Button variant="secondary" onClick={() => neuLaden()}>Erneut versuchen</Button>} />
      </div>
    );
  }

  const umschalten = (code: string) =>
    setAbgewaehlt((alt) => {
      const neu = new Set(alt);
      if (neu.has(code)) neu.delete(code);
      else neu.add(code);
      return neu;
    });
  const stand = new Date().toISOString();

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12 print:max-w-none print:p-0">
      <h1 className="text-3xl font-bold sm:text-4xl print:text-2xl">Sammel-Einkaufsliste</h1>
      <p className="mt-1 text-ink-muted print:hidden">
        Was nach dem Bestellschluss eingekauft werden muss – über mehrere Aktionen. Nur bestätigte, nicht stornierte Bestellungen.
      </p>
      <p className="mt-1 hidden text-sm print:block">
        Stand {datumZeit(stand)} · {gewaehlt.length} {gewaehlt.length === 1 ? "Aktion" : "Aktionen"} · {zahl(liste.artikel)} Artikel
        {(von || bis) && ` · Bestellschluss ${von ? `ab ${datum(`${von}T12:00:00Z`)}` : ""}${von && bis ? " " : ""}${bis ? `bis ${datum(`${bis}T12:00:00Z`)}` : ""}`}
      </p>

      <Card className="mt-6 print:hidden">
        <h2 className="text-xl font-bold">Auswahl</h2>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <Feld id="einkauf-von" label="Bestellschluss ab">
            <Input type="date" className="w-44" value={von} onChange={(e) => setVon(e.target.value)} />
          </Feld>
          <Feld id="einkauf-bis" label="Bestellschluss bis">
            <Input type="date" className="w-44" value={bis} onChange={(e) => setBis(e.target.value)} />
          </Feld>
          <label className="flex h-12 items-center gap-2 text-[15px]">
            <input type="checkbox" className="size-4 accent-[var(--color-primary)]" checked={mitEingekauft} onChange={(e) => setMitEingekauft(e.target.checked)} />
            Auch schon eingekaufte zeigen
          </label>
          {(von || bis) && <Button variant="ghost" className="h-12" onClick={() => { setVon(""); setBis(""); }}>Zeitraum zurücksetzen</Button>}
        </div>

        {kandidaten.length === 0 ? (
          <Leerzustand className="mt-4" titel="Keine Aktion im Bestellschluss" text="Sobald bei einer Aktion der Bestellschluss erreicht ist, erscheint sie hier." />
        ) : (
          <fieldset className="mt-5">
            <legend className="text-sm font-semibold text-ink-muted">Aktionen ({gewaehlt.length} von {kandidaten.length} ausgewählt)</legend>
            <ul className="mt-2 divide-y divide-line rounded-xl border border-line">
              {kandidaten.map((a) => {
                const status = aktionStatus(a);
                const artikel = liste.aktionen.find((x) => x.code === a.code)?.artikel;
                return (
                  <li key={a.code} className="flex flex-wrap items-center gap-x-3 gap-y-1 p-3">
                    <label className="flex min-w-0 flex-1 items-center gap-3">
                      <input type="checkbox" className="size-4 shrink-0 accent-[var(--color-primary)]" checked={!abgewaehlt.has(a.code)} onChange={() => umschalten(a.code)} />
                      <span className="min-w-0">
                        <span className="font-semibold">{a.gruppenname}</span>{" "}
                        <span className="tabular text-sm text-ink-muted">{a.code} · Bestellschluss {datum(a.endDatum)}</span>
                      </span>
                    </label>
                    <Badge ton={STATUS_TON[status]}>{STATUS_LABEL[status]}</Badge>
                    {!a.lieferadresse && <Badge ton="danger">Lieferadresse fehlt</Badge>}
                    {artikel !== undefined && <span className="tabular text-sm text-ink-muted">{zahl(artikel)} Artikel</span>}
                    <Link href={`/admin/aktionen/${a.code}/packliste`} className="text-sm font-semibold text-primary hover:underline">Packliste</Link>
                  </li>
                );
              })}
            </ul>
          </fieldset>
        )}
      </Card>

      {gewaehlt.length > 0 && (
        <section className="mt-6 print:mt-3" aria-labelledby="einkauf-liste">
          <div className="flex flex-wrap items-end justify-between gap-3 print:hidden">
            <h2 id="einkauf-liste" className="text-xl font-bold">Einkaufen: {zahl(liste.artikel)} Artikel</h2>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => csvHerunterladen(`einkauf-${stand.slice(0, 10)}.csv`, einkaufslisteAlsCsv(liste))}>
                <Download /> CSV
              </Button>
              <Button variant="secondary" onClick={() => window.print()}><Printer /> Drucken</Button>
            </div>
          </div>
          {liste.zeilen.length === 0 ? (
            <Leerzustand className="mt-3" titel="Keine Bestellungen" text="Die ausgewählten Aktionen haben keine bestätigten Bestellungen." />
          ) : (
            <div className="relative mt-3 overflow-x-auto rounded-xl border border-line bg-surface print:overflow-visible print:rounded-none print:border-0">
              <table className="w-full text-left text-[15px] print:text-[9.5pt]">
                <caption className="sr-only">Menge je Produkt und Aktion</caption>
                <thead className="border-b border-line bg-sand/60 text-sm print:bg-transparent">
                  <tr>
                    <th scope="col" className="p-3 print:p-1.5">Produkt</th>
                    {liste.aktionen.map((a) => (
                      <th key={a.code} scope="col" className="p-3 text-right font-semibold print:p-1.5">
                        <span className="block max-w-36 truncate print:max-w-none print:whitespace-normal" title={a.gruppenname}>{a.gruppenname}</span>
                        <span className="tabular block text-xs font-normal text-ink-muted">{a.code}</span>
                      </th>
                    ))}
                    <th scope="col" className="p-3 text-right print:p-1.5">Summe</th>
                    <th scope="col" className="hidden w-16 p-1.5 text-center print:table-cell">✓</th>
                  </tr>
                </thead>
                <tbody>
                  {liste.zeilen.map((z) => (
                    <tr key={z.produkt.id} className="border-b border-line">
                      <th scope="row" className="p-3 font-medium print:p-1.5">
                        {z.produkt.name}
                        <span className="block text-xs font-normal text-ink-muted">{z.produkt.inhalt}</span>
                      </th>
                      {liste.aktionen.map((a) => (
                        <td key={a.code} className="tabular p-3 text-right print:p-1.5">{z.jeAktion[a.code] || <span className="text-ink-muted/50">–</span>}</td>
                      ))}
                      <td className="tabular p-3 text-right text-lg font-bold print:p-1.5 print:text-[11pt]">{z.menge}</td>
                      <td className="hidden p-1.5 print:table-cell"><span className="mx-auto block size-4 border border-ink" aria-hidden /></td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-sand/60 font-bold print:bg-transparent">
                  <tr>
                    <th scope="row" className="p-3 print:p-1.5">Artikel gesamt</th>
                    {liste.aktionen.map((a) => <td key={a.code} className="tabular p-3 text-right print:p-1.5">{zahl(a.artikel)}</td>)}
                    <td className="tabular p-3 text-right print:p-1.5">{zahl(liste.artikel)}</td>
                    <td className="hidden print:table-cell" />
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
          <p className="mt-3 text-sm text-ink-muted print:hidden">
            Gepackt wird je Aktion nach der Packliste. Danach die Aktion auf ihrer Seite als „eingekauft“ markieren.
          </p>
        </section>
      )}
    </div>
  );
}
