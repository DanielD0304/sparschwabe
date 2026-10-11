"use client";

import { Trophy } from "lucide-react";
import { useState } from "react";
import { ProduktBild } from "@/components/ProduktBild";
import { Button } from "@/components/ui/button";
import { Leerzustand } from "@/components/ui/zustaende";
import { Tabelle, tabellenKopf, tabellenZeile } from "@/components/ui/tabelle";
import type { Aktion, Bestellung } from "@/data/types";
import type { AktionKennzahlen } from "@/lib/berechnungen";
import { bestellWerte, packliste } from "@/lib/berechnungen";
import { cn, euro, zahl } from "@/lib/utils";

export function Rangliste({ k }: { k: AktionKennzahlen }) {
  const [alle, setAlle] = useState(false);
  const aktiv = k.proTeilnehmer.filter((t) => t.artikel > 0);
  const max = aktiv[0]?.gruppenanteil ?? 1;
  const liste = alle ? aktiv : aktiv.slice(0, 8);
  const ohneVerkauf = k.proTeilnehmer.filter((t) => t.artikel === 0 && t.teilnehmerId !== null).length;

  if (aktiv.length === 0) {
    return <Leerzustand titel="Noch niemand auf der Liste" text="Der erste Verkauf bringt euch hier nach oben." />;
  }
  return (
    <div>
      <ol className="space-y-2.5">
        {liste.map((t, i) => (
          <li key={t.teilnehmerId ?? "direkt"} className="flex items-center gap-3">
            <span
              className={cn(
                "tabular grid size-8 shrink-0 place-items-center rounded-full text-sm font-bold",
                i === 0 ? "bg-gold text-ink" : i === 1 ? "bg-silber" : i === 2 ? "bg-bronze" : "bg-sand",
                t.teilnehmerId === null && "bg-primary-soft text-primary",
              )}
            >
              {t.teilnehmerId === null ? "↗" : i === 0 ? <Trophy className="size-4" aria-label="Platz 1" /> : i + 1}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-2">
                <span className={cn("min-w-0 truncate font-medium", t.teilnehmerId === null && "italic text-ink-muted")}>{t.name}</span>
                <span className="tabular shrink-0 text-sm"><span className="text-ink-muted">{zahl(t.artikel)} Stk. · </span><strong className="text-money">{euro(t.gruppenanteil)}</strong></span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-sand" aria-hidden>
                <div className={cn("h-full rounded-full", t.teilnehmerId === null ? "bg-primary/50" : "bg-money")} style={{ width: `${(t.gruppenanteil / max) * 100}%` }} />
              </div>
            </div>
          </li>
        ))}
      </ol>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-sm text-ink-muted">
        <span>{ohneVerkauf > 0 ? `${ohneVerkauf} haben noch keine Bestellung.` : "Alle haben schon Bestellungen. Stark!"}</span>
        {aktiv.length > 8 && (
          <Button variant="link" onClick={() => setAlle((a) => !a)}>
            {alle ? "Weniger anzeigen" : `Alle ${aktiv.length} anzeigen`}
          </Button>
        )}
      </div>
    </div>
  );
}

export function ProduktUebersicht({ k }: { k: AktionKennzahlen }) {
  const max = Math.max(1, ...k.proProdukt.map((p) => p.menge));
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {k.proProdukt.map(({ produkt, menge, gruppenanteil }) => (
        <li key={produkt.id} className="flex items-center gap-3 rounded-feld border border-line p-2.5 pr-4">
          <ProduktBild produkt={produkt} sizes="64px" className="w-16 shrink-0 rounded-lg" />
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{produkt.name}</p>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-sand" aria-hidden>
              <div className="h-full rounded-full" style={{ width: `${(menge / max) * 100}%`, background: produkt.farbe }} />
            </div>
            <p className="tabular mt-1 text-sm text-ink-muted">{zahl(menge)} bestellt · <span className="font-semibold text-money">{euro(gruppenanteil)}</span></p>
          </div>
        </li>
      ))}
    </ul>
  );
}

// Erlös pro Tag als schlichte Balken – zeigt den Verlauf der Aktion.
export function Verlauf({ aktion, bestellungen }: { aktion: Aktion; bestellungen: Bestellung[] }) {
  const start = new Date(aktion.startDatum);
  start.setHours(0, 0, 0, 0);
  const ende = Math.min(Date.now(), new Date(aktion.endDatum).getTime());
  const tage = Math.max(1, Math.ceil((ende - start.getTime()) / 86_400_000));
  const werte = Array.from({ length: tage }, () => 0);
  for (const b of bestellungen) {
    const i = Math.floor((new Date(b.datum).getTime() - start.getTime()) / 86_400_000);
    if (i >= 0 && i < tage) werte[i] += bestellWerte(b).gruppenanteil;
  }
  const max = Math.max(1, ...werte);
  const bester = werte.indexOf(Math.max(...werte));

  if (bestellungen.length === 0) return <Leerzustand titel="Noch kein Verlauf" text="Der Verlauf füllt sich mit der ersten Bestellung." />;

  return (
    <figure>
      <div className="flex h-36 items-end gap-[3px]" role="img" aria-label={`Erlös pro Tag über ${tage} Tage, bester Tag: Tag ${bester + 1} mit ${euro(werte[bester])}`}>
        {werte.map((w, i) => (
          <div
            key={i}
            title={`Tag ${i + 1}: ${euro(w)}`}
            className={cn("min-h-[3px] flex-1 rounded-t-[4px]", i === bester ? "bg-money" : "bg-money/35")}
            style={{ height: `${(w / max) * 100}%` }}
          />
        ))}
      </div>
      <figcaption className="mt-2 flex justify-between text-xs text-ink-muted">
        <span>Tag 1</span>
        <span>Bester Tag: <strong className="tabular text-ink">{euro(werte[bester])}</strong> (Tag {bester + 1})</span>
        <span>Tag {tage}</span>
      </figcaption>
      {/* Textalternative mit allen Werten (WCAG 1.1.1) */}
      <details className="mt-3">
        <summary className="cursor-pointer text-sm font-semibold text-primary">Werte je Tag als Tabelle</summary>
        <Tabelle beschriftung="Erlös für die Gruppe je Tag" rahmenClassName="mt-2 max-h-64 overflow-y-auto" className="text-sm">
          <thead className={tabellenKopf}>
            <tr>
              <th scope="col" className="p-2 font-semibold">Tag</th>
              <th scope="col" className="p-2 text-right font-semibold">Erlös</th>
            </tr>
          </thead>
          <tbody>
            {werte.map((w, i) => (
              <tr key={i} className={tabellenZeile}>
                <th scope="row" className="p-2 font-normal">Tag {i + 1}</th>
                <td className="tabular p-2 text-right">{euro(w)}</td>
              </tr>
            ))}
          </tbody>
        </Tabelle>
      </details>
    </figure>
  );
}

// Packliste: Wer bekommt welche Ware? So wird die Sammellieferung pro Person vorsortiert.
// Gleiche Berechnung wie die Packliste des Teams (packliste in src/lib/berechnungen.ts).
export function Verteilung({ aktion, bestellungen }: { aktion: Aktion; bestellungen: Bestellung[] }) {
  const liste = packliste(aktion, bestellungen);
  // Nur Produkte zeigen, die in dieser Aktion bestellt wurden – sonst wird die Tabelle unnötig breit.
  const produkte = liste.summe.map((z) => z.produkt);
  const zeilen = [...liste.teilnehmer, ...(liste.ohneZuordnung ? [liste.ohneZuordnung] : [])].map((b) => ({
    id: b.teilnehmerId,
    name: b.teilnehmerId ? b.name : `${b.name} – übergibt die Kontaktperson`,
    mengen: new Map(b.positionen.map((z) => [z.produkt.id, z.menge])),
  }));
  const summe = (pid: string) => liste.summe.find((z) => z.produkt.id === pid)?.menge ?? 0;

  if (zeilen.length === 0) return <Leerzustand titel="Noch nichts zu verteilen" text="Sobald Bestellungen da sind, seht ihr hier, wer welche Ware bekommt." />;

  return (
    <Tabelle beschriftung="Verteilung der Ware pro Person" className="min-w-[34rem]">
        <thead className="border-b border-line bg-sand/60 text-sm">
          <tr>
            <th scope="col" className="sticky left-0 bg-sand p-3 font-semibold">Wer</th>
            {produkte.map((p) => (
              <th key={p.id} scope="col" className="p-3 text-right font-semibold">
                <span className="inline-flex items-center gap-1.5"><span className="size-2.5 rounded-full" style={{ background: p.farbe }} aria-hidden />{p.name.split(",")[0]}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {zeilen.map((z) => (
            <tr key={z.id ?? "ohne"} className="border-b border-line">
              <th scope="row" className={cn("sticky left-0 bg-surface p-3 font-medium", z.id === null && "italic text-ink-muted")}>{z.name}</th>
              {produkte.map((p) => (
                <td key={p.id} className="tabular p-3 text-right">{z.mengen.get(p.id) || <span className="text-ink-muted/50">–</span>}</td>
              ))}
            </tr>
          ))}
        </tbody>
        <tfoot className="bg-sand/60 font-bold">
          <tr>
            <th scope="row" className="sticky left-0 bg-sand p-3">Gesamt</th>
            {produkte.map((p) => <td key={p.id} className="tabular p-3 text-right">{summe(p.id)}</td>)}
          </tr>
        </tfoot>
      </Tabelle>
  );
}
