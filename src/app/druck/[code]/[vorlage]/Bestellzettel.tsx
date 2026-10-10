import { QrCode } from "@/components/QrCode";
import { BRAND } from "@/lib/brand";
import { datum, euro } from "@/lib/utils";
import { bestellzettelProdukte, kurzLink, type VorlagenAktion } from "@/lib/vorlagen";

const LEERZEILEN = 9;

// Papier-Bestellzettel für die Haustür (A4 quer). Spalten wie in der Haustür-Erfassung im Dashboard:
// „Verkauft von“ oben, je Zeile Kundin/Kunde, E-Mail (freiwillig) und eine Mengenspalte je Produkt in Katalog-Reihenfolge.
export function BestellzettelBlatt({ aktion, url, herkunft }: { aktion: VorlagenAktion; url: string; herkunft: string }) {
  const produkte = bestellzettelProdukte();
  return (
    <article className="druck-blatt w-full min-w-[960px] bg-white text-sm text-ink print:min-w-0 print:text-[9pt]">
      <header className="flex items-start justify-between gap-6">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted print:text-[8pt]">Bestellzettel · {aktion.code}</p>
          <h1 className="text-xl font-bold print:text-[14pt]">{aktion.gruppenname} sammelt für „{aktion.projekt}“</h1>
          <p className="mt-0.5">
            Bestellschluss: <strong className="tabular">{datum(aktion.endDatum)}</strong> · Bitte bis dahin im Dashboard unter
            „Bestellungen → Bestellung eintragen“ übertragen.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <p className="text-right text-xs print:text-[8pt]">Lieber online?<br /><span className="font-semibold break-all">{kurzLink(url)}</span></p>
          <QrCode wert={url} label={`QR-Code zum Sammel-Link: ${url}`} className="w-16 print:w-[18mm]" />
        </div>
      </header>

      <p className="mt-3 flex items-end gap-2 text-base font-semibold print:text-[11pt]">
        Verkauft von: <span className="inline-block w-72 border-b border-ink" aria-hidden />
      </p>

      <h2 className="sr-only">Produkte</h2>
      <ol className="druck-block mt-3 grid grid-cols-3 gap-x-6 gap-y-1.5 border-y-2 border-ink py-2">
        {produkte.map((p) => (
          <li key={p.id} className="flex gap-2 leading-tight">
            <span className="w-4 shrink-0 font-bold">{p.nr}</span>
            <span className="min-w-0 flex-1">
              <span className="font-semibold">{p.name}</span>
              <span className="block text-xs text-ink-muted print:text-[7.5pt]">{p.inhalt}{p.grundpreis && ` · ${p.grundpreis}`}</span>
            </span>
            <span className="tabular shrink-0 font-semibold">{euro(p.preis)}</span>
          </li>
        ))}
      </ol>

      <table className="mt-3 w-full table-fixed border-collapse text-left">
        <caption className="sr-only">Bestellungen: Name, E-Mail und Menge je Produkt</caption>
        <colgroup>
          <col className="w-[3%]" />
          <col className="w-[22%]" />
          <col className="w-[16%]" />
          {produkte.map((p) => <col key={p.id} />)}
          <col className="w-[7%]" />
        </colgroup>
        <thead>
          <tr className="text-xs leading-tight print:text-[7.5pt]">
            <th scope="col" className="border border-ink px-1 py-1 align-bottom">#</th>
            <th scope="col" className="border border-ink px-1 py-1 align-bottom">Kundin / Kunde (Name)</th>
            <th scope="col" className="border border-ink px-1 py-1 align-bottom">E-Mail (freiwillig)</th>
            {produkte.map((p) => (
              <th key={p.id} scope="col" className="border border-ink px-0.5 py-1 text-center align-bottom">
                <span className="block text-sm font-bold print:text-[10pt]">{p.nr}</span>
                <span className="block text-[10px] leading-tight font-normal hyphens-auto [overflow-wrap:anywhere] print:text-[6.5pt]" lang="de">{p.kurzname}</span>
              </th>
            ))}
            <th scope="col" className="border border-ink px-1 py-1 text-right align-bottom">Betrag</th>
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: LEERZEILEN }, (_, i) => (
            <tr key={i} className="h-9 print:h-[8mm]">
              <td className="tabular border border-ink px-1 text-ink-muted">{i + 1}</td>
              <td className="border border-ink" />
              <td className="border border-ink" />
              {produkte.map((p) => <td key={p.id} className="border border-ink" />)}
              <td className="border border-ink" />
            </tr>
          ))}
        </tbody>
      </table>

      <p className="mt-3 font-semibold">
        Bezahlt wird bar bei der Übergabe der Ware – keine Vorkasse. Die Ware kommt nach dem Bestellschluss.
      </p>
      <p className="mt-1 text-xs text-ink-muted print:text-[7.5pt]">
        Name und E-Mail nutzen wir nur für diese Bestellung. Hinweise für Bestellende und zum Datenschutz: {kurzLink(`${herkunft}/hinweise-bestellende`)} · Organisiert mit {BRAND}.
      </p>
    </article>
  );
}
