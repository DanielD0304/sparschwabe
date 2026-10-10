"use client";

import { ArrowLeft, Printer } from "lucide-react";
import Link from "next/link";
import { notFound, useParams, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Fehlerzustand, Ladezustand } from "@/components/ui/zustaende";
import type { DashboardDaten } from "@/data/api";
import { aktionKennzahlen } from "@/lib/berechnungen";
import { ablage, useApi } from "@/lib/useApi";
import { useSeitentitel } from "@/lib/useSeitentitel";
import { cn } from "@/lib/utils";
import { druckPfad, druckVorlage, sammelLinkUrl } from "@/lib/vorlagen";
import { Aushang } from "./Aushang";
import { BestellzettelBlatt } from "./Bestellzettel";
import { ElternbriefBlatt } from "./Elternbrief";

// Druckvorlagen (Paket 14): Elternbrief, Flyer, Plakat, Bestellzettel. Gedruckt über den Druckdialog des Browsers
// (Druck-CSS, Seitengröße je Format); „Als PDF speichern“ im Druckdialog ergibt eine PDF-Datei.
// Zugriff wie das Dashboard: Verwaltungslink (?k=… oder auf diesem Gerät gemerkt) oder Admin-Sitzung.
export default function DruckSeite() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-4xl px-4 py-10"><Ladezustand zeilen={4} /></div>}>
      <Druck />
    </Suspense>
  );
}

function Druck() {
  const { code, vorlage: vorlageId } = useParams<{ code: string; vorlage: string }>();
  const params = useSearchParams();
  const vorlage = druckVorlage(vorlageId);
  const merk = `sparschwabe:verwaltung:${code.toUpperCase()}`;
  const [token, setToken] = useState<string | null | undefined>(undefined);
  useEffect(() => setToken(params.get("k") ?? ablage.lesen<string>(merk)), [params, merk]);
  const [herkunft, setHerkunft] = useState("");
  useEffect(() => setHerkunft(window.location.origin), []);
  const { daten, fehler, laedt } = useApi<DashboardDaten>(token === undefined ? null : `/api/aktionen/${code}${token ? `?k=${encodeURIComponent(token)}` : ""}`);
  useSeitentitel(daten && vorlage ? `${vorlage.titel} ${daten.aktion.gruppenname}` : fehler ? "Kein Zugriff" : undefined);
  if (!vorlage) notFound();
  const format = vorlage.formate.find((f) => f.id === params.get("format")) ?? vorlage.formate[0];
  const zurueck = `/aktion/${code}?${new URLSearchParams({ ...(token ? { k: token } : {}), tab: "materialien" })}`;

  if (!daten || !herkunft) {
    if (laedt || token === undefined || (daten && !herkunft)) return <div className="mx-auto max-w-4xl px-4 py-10"><Ladezustand zeilen={4} /></div>;
    return (
      <div className="mx-auto max-w-4xl px-4 py-16">
        <Fehlerzustand
          titel="Kein Zugriff auf diese Vorlage"
          text="Die Druckvorlagen öffnen sich nur über den Verwaltungslink. Öffne zuerst euer Dashboard."
          aktion={<Button asChild variant="secondary"><Link href={`/aktion/link-anfordern?code=${encodeURIComponent(code.toUpperCase())}`}>Link verloren? Neuen anfordern</Link></Button>}
        />
      </div>
    );
  }

  const { aktion } = daten;
  const url = sammelLinkUrl(herkunft, aktion.code);
  const erreicht = aktionKennzahlen(aktion, daten.bestellungen).gruppenanteil;
  const stand = new Date().toISOString();
  const zweiAufA4 = vorlage.id === "flyer" && format.id === "a4-2";

  return (
    <div className="px-4 py-6 sm:px-6 print:p-0">
      {/* Seitengröße und Rand gelten nur für diese Vorlage (überschreibt das A4-Standardformat aus globals.css) */}
      <style>{`@page { size: ${format.seite}; margin: ${format.rand}; }`}</style>

      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href={zurueck} className="inline-flex items-center gap-1 text-sm font-semibold text-ink-muted hover:text-primary">
          <ArrowLeft className="size-4" aria-hidden /> Zum Dashboard
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          {vorlage.formate.length > 1 && (
            <nav aria-label="Format" className="flex gap-1 rounded-full bg-sand p-1">
              {vorlage.formate.map((f) => (
                <Link
                  key={f.id}
                  href={druckPfad(aktion.code, vorlage.id, params.get("k"), f.id)}
                  replace
                  aria-current={f.id === format.id ? "page" : undefined}
                  className={cn("rounded-full px-3 py-1.5 text-sm font-semibold", f.id === format.id ? "bg-white text-ink shadow-sm" : "text-ink-muted hover:text-ink")}
                >
                  {f.label}
                </Link>
              ))}
            </nav>
          )}
          <Button onClick={() => window.print()}><Printer /> Drucken</Button>
        </div>
      </div>
      <p className="mx-auto mt-2 max-w-5xl text-sm text-ink-muted print:hidden">
        {vorlage.titel} im Format {format.label}. Im Druckdialog Papierformat {format.seite.split(" ")[0]} wählen; Schwarz-Weiß reicht. Als PDF speichern geht dort auch.
      </p>

      <div className="mt-6 overflow-x-auto print:mt-0 print:overflow-visible">
        <div className={cn("mx-auto w-fit max-w-full rounded-sm bg-white p-6 shadow-[0_2px_16px_rgba(31,26,23,0.12)] print:w-auto print:max-w-none print:p-0 print:shadow-none", vorlage.id === "bestellzettel" && "max-w-none")}>
          {vorlage.id === "elternbrief" && <ElternbriefBlatt aktion={aktion} url={url} herkunft={herkunft} erreicht={erreicht} stand={stand} />}
          {vorlage.id === "bestellzettel" && <BestellzettelBlatt aktion={aktion} url={url} herkunft={herkunft} />}
          {vorlage.id === "plakat" && (
            <div style={{ width: `${format.breite}mm`, maxWidth: "100%" }}>
              <Aushang aktion={aktion} url={url} erreicht={erreicht} stand={stand} art="plakat" breite={format.breite} hoehe={format.hoehe} />
            </div>
          )}
          {vorlage.id === "flyer" && (
            <div className="flex">
              <div style={{ width: `${format.breite}mm`, maxWidth: zweiAufA4 ? "50%" : "100%" }}>
                <Aushang aktion={aktion} url={url} erreicht={erreicht} stand={stand} art="flyer" breite={format.breite} hoehe={format.hoehe} />
              </div>
              {zweiAufA4 && (
                <>
                  {/* Schnittlinie zwischen den beiden Flyern */}
                  <div className="mx-[8mm] border-l border-dashed border-ink-muted" aria-hidden />
                  <div style={{ width: `${format.breite}mm`, maxWidth: "50%" }}>
                    <Aushang aktion={aktion} url={url} erreicht={erreicht} stand={stand} art="flyer" breite={format.breite} hoehe={format.hoehe} />
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
