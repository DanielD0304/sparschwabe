import Image from "next/image";
import { QrCode } from "@/components/QrCode";
import { AKTION_TYP_LABEL } from "@/data/types";
import { BRAND } from "@/lib/brand";
import { cn, datum } from "@/lib/utils";
import { anteilText, kurzLink, type VorlagenAktion } from "@/lib/vorlagen";
import { ZielBalken } from "./ZielBalken";

// Flyer (A5) und Plakat (A4/A3): gleiche Gestaltung, skaliert mit der Blattbreite (Container-Einheiten cqw).
// „breite“/„hoehe“ = bedruckbare Fläche in mm (Seite minus Rand), damit alles auf genau ein Blatt passt.
export function Aushang({
  aktion,
  url,
  erreicht,
  stand,
  art,
  breite,
  hoehe,
  className,
}: {
  aktion: VorlagenAktion;
  url: string;
  erreicht: number;
  stand: string;
  art: "flyer" | "plakat";
  breite: number;
  hoehe: number;
  className?: string;
}) {
  return (
    <article
      className={cn("druck-blatt overflow-hidden bg-white text-ink", className)}
      style={{ width: "100%", maxWidth: `${breite}mm`, aspectRatio: `${breite} / ${hoehe}`, containerType: "inline-size" }}
    >
      <div className="flex h-full flex-col gap-[2.4cqw] p-[4.5cqw] text-[3.2cqw] leading-snug">
        <div className="flex items-center justify-between gap-[2cqw] text-[3cqw] font-semibold">
          <span className="flex items-center gap-[1.5cqw] font-display font-extrabold">
            <Image src="/marke/sparschwabe-schwein.png" alt="" width={64} height={64} className="size-[6cqw]" />
            {BRAND}
          </span>
          <span className="rounded-full border-[0.3cqw] border-ink px-[2cqw] py-[0.4cqw]">{AKTION_TYP_LABEL[aktion.typ]}</span>
        </div>

        <div>
          <p className="text-[3cqw] font-bold uppercase tracking-wider text-primary">Spendenaktion</p>
          <h1 className="mt-[0.5cqw] line-clamp-3 text-[7.2cqw] leading-[1.05] font-extrabold">{aktion.gruppenname}</h1>
          <p className="mt-[1cqw] line-clamp-2 text-[4.4cqw] leading-tight">
            sammelt für <strong className="font-display">„{aktion.projekt}“</strong>
          </p>
        </div>

        <ZielBalken ziel={aktion.zielbetrag} erreicht={erreicht} stand={stand} ausmalen={art === "plakat"} className="text-[3.3cqw]" />

        <div className="flex min-h-0 flex-1 items-center gap-[4cqw]">
          <ol className="flex-1 space-y-[1.6cqw]">
            {[
              <>QR-Code scannen, Namen eintragen und den <strong>persönlichen Bestell-Link</strong> holen.</>,
              <>Link an Familie und Freunde schicken – von jedem <strong>vorbestellten</strong> Artikel gehen {anteilText()} an uns.</>,
              <><strong>Bar bezahlen</strong> bei der Übergabe der Ware. Keine Vorkasse.</>,
            ].map((schritt, i) => (
              <li key={i} className="flex gap-[2cqw]">
                <span className="grid size-[6cqw] shrink-0 place-items-center rounded-full border-[0.4cqw] border-ink font-display font-bold">{i + 1}</span>
                <span className="pt-[0.6cqw]">{schritt}</span>
              </li>
            ))}
          </ol>
          <div className="w-[33cqw] shrink-0 text-center">
            <QrCode wert={url} label={`QR-Code zum Gruppen-Link: ${url}`} className="w-full" />
          </div>
        </div>

        <div className="flex items-end justify-between gap-[3cqw] border-t-[0.4cqw] border-ink pt-[2.5cqw]">
          <div className="min-w-0">
            <p className="text-[3cqw] font-semibold uppercase tracking-wider">Bestellschluss</p>
            <p className="tabular font-display text-[6.2cqw] leading-none font-extrabold">{datum(aktion.endDatum)}</p>
          </div>
          <p className="tabular min-w-0 text-right text-[3.2cqw] font-bold break-all">{kurzLink(url)}</p>
        </div>
      </div>
    </article>
  );
}
