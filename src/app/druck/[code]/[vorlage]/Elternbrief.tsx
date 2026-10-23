import { QrCode } from "@/components/QrCode";
import { BRAND } from "@/lib/brand";
import { datum } from "@/lib/utils";
import { elternbrief, kurzLink, type VorlagenAktion } from "@/lib/vorlagen";
import { ZielBalken } from "./ZielBalken";

// Elternbrief (A4 hoch) mit demselben Text wie die Vorlage zum Kopieren, dazu QR-Code, Bestellschluss und Zielbalken.
export function ElternbriefBlatt({ aktion, url, herkunft, erreicht, stand }: { aktion: VorlagenAktion; url: string; herkunft: string; erreicht: number; stand: string }) {
  const brief = elternbrief(aktion, url);
  return (
    <article className="druck-blatt mx-auto w-full max-w-[170mm] bg-white text-fliess leading-relaxed text-ink print:text-[11pt]">
      <div className="flex items-start justify-between gap-6 text-sm print:text-[10pt]">
        <p>
          <strong>{aktion.gruppenname}</strong>
          {aktion.kontakt.name && <><br />{aktion.kontakt.name}</>}
        </p>
        <p className="tabular shrink-0">{datum(stand)}</p>
      </div>

      <h1 className="mt-10 text-xl font-bold print:mt-[14mm] print:text-[14pt]">{brief.betreff}</h1>
      <p className="mt-5">{brief.anrede}</p>
      {brief.absaetze.map((a) => <p key={a} className="mt-3">{a}</p>)}

      <div className="druck-block mt-6 flex items-center gap-6 rounded-feld border-2 border-ink p-5 print:rounded-[3mm]">
        <QrCode wert={url} label={`QR-Code zum Gruppen-Link: ${url}`} className="w-32 shrink-0 print:w-[34mm]" />
        <div className="min-w-0 flex-1">
          <p className="font-bold">Hier mitmachen und den eigenen Bestell-Link holen</p>
          <p className="tabular font-semibold break-all">{kurzLink(url)}</p>
          <p className="mt-1">Bestellschluss: <strong className="tabular">{datum(aktion.endDatum)}</strong></p>
          <ZielBalken ziel={aktion.zielbetrag} erreicht={erreicht} stand={stand} className="mt-3 text-sm print:text-[9pt]" />
        </div>
      </div>

      <p className="mt-6">
        {brief.gruss.map((z, i) => <span key={z}>{i > 0 && <br />}{z}</span>)}
      </p>

      <p className="mt-10 border-t border-line pt-2 text-xs text-ink-muted print:text-[8pt]">
        Organisiert mit {BRAND}. Hinweise für Bestellende und zum Datenschutz: {kurzLink(`${herkunft}/hinweise-bestellende`)}
      </p>
    </article>
  );
}
