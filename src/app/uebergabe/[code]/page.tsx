"use client";

import { ArrowLeft, Printer } from "lucide-react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Fehlerzustand, Leerzustand, Ladezustand } from "@/components/ui/zustaende";
import type { DashboardDaten } from "@/data/api";
import type { UebergabeBlock } from "@/lib/berechnungen";
import { ablage, useApi } from "@/lib/useApi";
import { useSeitentitel } from "@/lib/useSeitentitel";
import { datumZeit, euro, zahl } from "@/lib/utils";

// Druckansicht der Übergabeliste (Paket 13), A4: je Teilnehmer eine Seite mit Bestellenden, Ware, Betrag und Kästchen
// „übergeben“ / „kassiert“ (schon gesetzte Haken sind angekreuzt). ?t=<Teilnehmer-ID> bzw. „ohne“ druckt nur diesen Block.
// Zugriff wie das Dashboard: Verwaltungslink (?k=… oder auf diesem Gerät gemerkt) oder Admin-Sitzung.
export default function UebergabeDruckSeite() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-4xl px-4 py-10"><Ladezustand zeilen={4} /></div>}>
      <UebergabeDruck />
    </Suspense>
  );
}

function UebergabeDruck() {
  const { code } = useParams<{ code: string }>();
  const params = useSearchParams();
  const merk = `sparschwabe:verwaltung:${code.toUpperCase()}`;
  const [token, setToken] = useState<string | null | undefined>(undefined);
  useEffect(() => setToken(params.get("k") ?? ablage.lesen<string>(merk)), [params, merk]);
  const { daten, fehler, laedt } = useApi<DashboardDaten>(token === undefined ? null : `/api/aktionen/${code}${token ? `?k=${encodeURIComponent(token)}` : ""}`);
  const auswahl = params.get("t");
  useSeitentitel(daten ? `Übergabeliste ${daten.aktion.gruppenname}` : fehler ? "Kein Zugriff" : undefined);
  const zurueck = `/aktion/${code}${token ? `?k=${encodeURIComponent(token)}` : ""}`;

  if (!daten) {
    if (laedt || token === undefined) return <div className="mx-auto max-w-4xl px-4 py-10"><Ladezustand zeilen={4} /></div>;
    return (
      <div className="mx-auto max-w-4xl px-4 py-16">
        <Fehlerzustand
          titel="Kein Zugriff auf diese Liste"
          text="Die Übergabeliste öffnet sich nur über den Verwaltungslink. Öffne zuerst euer Dashboard."
          aktion={<Button asChild variant="secondary"><Link href={`/aktion/link-anfordern?code=${encodeURIComponent(code.toUpperCase())}`}>Link verloren? Neuen anfordern</Link></Button>}
        />
      </div>
    );
  }

  const { aktion, uebergabe } = daten;
  const bloecke = (uebergabe?.bloecke ?? []).filter((b) => !auswahl || (auswahl === "ohne" ? b.teilnehmerId === null : b.teilnehmerId === auswahl));
  const stand = new Date().toISOString();

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 print:max-w-none print:p-0">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href={zurueck} className="inline-flex items-center gap-1 text-sm font-semibold text-ink-muted hover:text-primary">
          <ArrowLeft className="size-4" aria-hidden /> Zum Dashboard
        </Link>
        <Button onClick={() => window.print()} disabled={bloecke.length === 0}><Printer /> Drucken</Button>
      </div>
      {!uebergabe ? (
        <Leerzustand className="mt-6" titel="Noch nicht geliefert" text="Die Übergabeliste gibt es, sobald die Lieferung bei euch angekommen ist." />
      ) : bloecke.length === 0 ? (
        <Leerzustand className="mt-6" titel="Nichts zu übergeben" text="Für diese Auswahl gibt es keine bestätigten Bestellungen." />
      ) : (
        bloecke.map((b, i) => <DruckBlock key={b.teilnehmerId ?? "ohne"} block={b} gruppe={aktion.gruppenname} code={aktion.code} kontakt={aktion.kontakt.name} stand={stand} neueSeite={i > 0} />)
      )}
    </div>
  );
}

function DruckBlock({ block, gruppe, code, kontakt, stand, neueSeite }: { block: UebergabeBlock; gruppe: string; code: string; kontakt: string; stand: string; neueSeite: boolean }) {
  const ohne = block.teilnehmerId === null;
  return (
    <section className={`${neueSeite ? "druck-seite mt-10 print:mt-0" : "mt-6 print:mt-0"} rounded-feld border border-line bg-surface p-6 print:rounded-none print:border-0 print:p-0`}>
      <p className="text-sm font-semibold uppercase tracking-wider text-ink-muted">Übergabeliste · {gruppe} · {code} · Stand {datumZeit(stand)}</p>
      <h1 className="mt-1 text-2xl font-bold">{ohne ? "Bestellungen ohne Zuordnung (Kontaktperson)" : `Für ${block.name}`}</h1>
      <p className="mt-1 text-fliess">
        {zahl(block.anzahl)} {block.anzahl === 1 ? "Bestellung" : "Bestellungen"} · zu kassieren {euro(block.zuKassieren)}
        {block.kassiert > 0 && ` · davon schon kassiert ${euro(block.kassiert)}`}. Bring die Ware vorbei, kassiere bar und hak beides ab.
      </p>
      <table className="mt-4 w-full text-left text-fliess print:text-[10pt]">
        <thead className="border-b-2 border-ink text-sm">
          <tr>
            <th scope="col" className="py-1.5 pr-2">Für</th>
            <th scope="col" className="py-1.5 pr-2">Ware</th>
            <th scope="col" className="py-1.5 pr-2 text-right">Betrag</th>
            <th scope="col" className="w-20 py-1.5 text-center">Übergeben</th>
            <th scope="col" className="w-20 py-1.5 text-center">Kassiert</th>
          </tr>
        </thead>
        <tbody>
          {block.bestellungen.map((b) => (
            <tr key={b.id} className="border-b border-line align-top">
              <td className="py-2 pr-2 font-semibold">{b.besteller}</td>
              <td className="py-2 pr-2">{b.positionen.map((p) => <div key={p.produktId}>{p.menge}× {p.name}</div>)}</td>
              <td className="tabular py-2 pr-2 text-right font-semibold">{euro(b.betrag)}</td>
              <td className="py-2 text-center"><Kaestchen an={!!b.uebergebenAm} /></td>
              <td className="py-2 text-center"><Kaestchen an={!!b.kassiertAm} /></td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="font-bold">
            <th scope="row" colSpan={2} className="py-2 pr-2 text-left">Zusammen</th>
            <td className="tabular py-2 pr-2 text-right">{euro(block.zuKassieren)}</td>
            <td colSpan={2} />
          </tr>
        </tfoot>
      </table>
      {!ohne && <p className="mt-4 text-sm text-ink-muted">Das kassierte Geld gibst du an {kontakt || "eure Kontaktperson"} weiter.</p>}
    </section>
  );
}

function Kaestchen({ an }: { an: boolean }) {
  return (
    <span className="mx-auto grid size-4 place-items-center border border-ink text-mini leading-none font-bold" role="img" aria-label={an ? "erledigt" : "offen"}>
      {an ? "✓" : ""}
    </span>
  );
}
