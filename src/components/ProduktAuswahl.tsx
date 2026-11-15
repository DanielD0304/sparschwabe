"use client";

import { Minus, Plus } from "lucide-react";
import { useId, useState } from "react";
import { ProduktBild } from "@/components/ProduktBild";
import { getProdukt, imKatalog, KATALOG, nurKontaktperson, VARIANTENGRUPPEN } from "@/data/produkte";
import type { Produkt } from "@/data/types";
import { grundpreisText } from "@/lib/berechnungen";
import { cn, euro } from "@/lib/utils";

// Höchstmenge je Produkt – dieselbe Grenze prüft der Server in positionenPruefen.
export const MAX_MENGE = 20;

export type Korb = Record<string, number>;

export const korbAusPositionen = (positionen: { produktId: string; menge: number }[]): Korb =>
  Object.fromEntries(positionen.map((p) => [p.produktId, Math.min(p.menge, MAX_MENGE)]));

export const positionenAusKorb = (korb: Korb) =>
  Object.entries(korb).filter(([, m]) => m > 0).map(([produktId, menge]) => ({ produktId, menge }));

export const korbAendern = (korb: Korb, id: string, delta: number): Korb => ({
  ...korb,
  [id]: Math.max(0, Math.min(MAX_MENGE, (korb[id] ?? 0) + delta)),
});

// Bestellbar: Katalog, öffentlich (Sammel-Link, „Bestellung ändern“) ohne Produkte „nurKontaktperson“.
const bestellbar = (p: Produkt, oeffentlich: boolean) => imKatalog(p) && !(oeffentlich && nurKontaktperson(p));

// Bestellbare Produkte plus solche, die in einer bestehenden Bestellung stehen, aber nicht (mehr) bestellbar sind.
// Letztere lassen sich nur verringern (der Server prüft dasselbe in sortimentPruefen).
export function auswahlListe(bisher: Korb | undefined, oeffentlich: boolean): Produkt[] {
  const gesperrt = Object.entries(bisher ?? {})
    .filter(([, m]) => m > 0)
    .map(([id]) => getProdukt(id))
    .filter((p): p is Produkt => !!p && !bestellbar(p, oeffentlich));
  return [...KATALOG.filter((p) => bestellbar(p, oeffentlich)), ...gesperrt];
}

// Fasst bestellbare Sorten einer Variantengruppe zu einem Eintrag zusammen (z. B. „Bio-Honig 200 g“ mit Sorten-Auswahl).
// Gesperrte Produkte bleiben einzeln, damit sie sichtbar nur noch verringert werden können.
export type AuswahlEintrag = { schluessel: string; titel: string; auswahlLabel: string | null; produkte: Produkt[] };

export function auswahlEintraege(liste: Produkt[], oeffentlich: boolean): AuswahlEintrag[] {
  const eintraege: AuswahlEintrag[] = [];
  const gruppen = new Map<string, AuswahlEintrag>();
  for (const p of liste) {
    const g = p.variantengruppe && bestellbar(p, oeffentlich) ? VARIANTENGRUPPEN[p.variantengruppe] : undefined;
    if (!g || !p.variantengruppe) {
      eintraege.push({ schluessel: `p:${p.id}`, titel: p.name, auswahlLabel: null, produkte: [p] });
      continue;
    }
    const vorhanden = gruppen.get(p.variantengruppe);
    if (vorhanden) vorhanden.produkte.push(p);
    else {
      const neu = { schluessel: `g:${p.variantengruppe}`, titel: g.name, auswahlLabel: g.auswahl, produkte: [p] };
      gruppen.set(p.variantengruppe, neu);
      eintraege.push(neu);
    }
  }
  return eintraege;
}

const obergrenze = (p: Produkt, bisher: Korb | undefined, oeffentlich: boolean) => (bestellbar(p, oeffentlich) ? MAX_MENGE : Math.min(MAX_MENGE, bisher?.[p.id] ?? 0));

type AuswahlProps = { korb: Korb; onAendern: (id: string, delta: number) => void; bisher?: Korb };

const variantenName = (p: Produkt) => p.variante ?? p.name;

// Auswahl der Sorte; Sorten mit Menge zeigen die Menge in Klammern.
function SortenWahl({ eintrag, korb, gewaehlt, onWahl, klein }: { eintrag: AuswahlEintrag; korb: Korb; gewaehlt: Produkt; onWahl: (id: string) => void; klein?: boolean }) {
  const id = useId();
  return (
    <div className={cn("flex items-center gap-2", klein ? "mt-1" : "mt-2")}>
      <label htmlFor={id} className="text-sm text-ink-muted">
        {eintrag.auswahlLabel}
      </label>
      <select
        id={id}
        value={gewaehlt.id}
        onChange={(e) => onWahl(e.target.value)}
        className="min-w-0 flex-1 rounded-feld border border-line bg-surface px-2 py-1.5 text-fliess"
      >
        {eintrag.produkte.map((v) => (
          <option key={v.id} value={v.id}>
            {variantenName(v)} – {euro(v.vk)}
            {(korb[v.id] ?? 0) > 0 ? ` (${korb[v.id]} gewählt)` : ""}
          </option>
        ))}
      </select>
    </div>
  );
}

// Zusammenfassung der gewählten Sorten einer Gruppe, z. B. „2× Waldhonig, 1× Lindenhonig“.
function GewaehlteSorten({ eintrag, korb }: { eintrag: AuswahlEintrag; korb: Korb }) {
  const gewaehlt = eintrag.produkte.filter((v) => (korb[v.id] ?? 0) > 0);
  if (eintrag.produkte.length < 2 || gewaehlt.length === 0) return null;
  return <p className="mt-1 text-xs font-semibold text-primary">Im Korb: {gewaehlt.map((v) => `${korb[v.id]}× ${variantenName(v)}`).join(", ")}</p>;
}

// Startwert der Auswahl: erste Sorte mit Menge, sonst die erste Sorte.
const startSorte = (e: AuswahlEintrag, korb: Korb) => (e.produkte.find((v) => (korb[v.id] ?? 0) > 0) ?? e.produkte[0]).id;

function AuswahlZeile({ eintrag, korb, onAendern, bisher }: AuswahlProps & { eintrag: AuswahlEintrag }) {
  const [wahl, setWahl] = useState(() => startSorte(eintrag, korb));
  const p = eintrag.produkte.find((v) => v.id === wahl) ?? eintrag.produkte[0];
  const menge = korb[p.id] ?? 0;
  const gesamt = eintrag.produkte.reduce((s, v) => s + (korb[v.id] ?? 0), 0);
  const max = obergrenze(p, bisher, true);
  const gp = grundpreisText(p);
  const titel = eintrag.auswahlLabel ? eintrag.titel : p.name;
  const label = eintrag.auswahlLabel ? `${eintrag.titel}, ${variantenName(p)}` : p.name;
  return (
    <li className={cn("flex gap-3 rounded-card border bg-surface p-3 transition-colors", gesamt > 0 ? "border-primary" : "border-line")}>
      <ProduktBild produkt={p} sizes="(min-width: 640px) 128px, 96px" className="w-20 shrink-0 self-start rounded-feld min-[360px]:w-24 sm:w-32" />
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="font-semibold leading-snug">{titel}</p>
        {eintrag.auswahlLabel && <SortenWahl eintrag={eintrag} korb={korb} gewaehlt={p} onWahl={setWahl} />}
        <p className="mt-0.5 line-clamp-2 text-sm text-ink-muted">{bestellbar(p, true) ? p.kurzbeschreibung : imKatalog(p) ? "Bestellt nur die Kontaktperson der Gruppe – nur noch weniger möglich." : "Nicht mehr im Sortiment – nur noch weniger möglich."}</p>
        <p className="mt-0.5 text-xs text-ink-muted">{p.inhalt}{gp && ` · ${gp}`}</p>
        <GewaehlteSorten eintrag={eintrag} korb={korb} />
        <div className="mt-auto flex items-end justify-between gap-2 pt-2">
          <div>
            <p className="tabular font-bold">{euro(p.vk)}</p>
            <p className="tabular text-base font-bold text-money">+{euro(p.gruppenanteil)} für die Gruppe</p>
          </div>
          <div className="flex items-center gap-1" role="group" aria-label={`Menge ${label}`}>
            <button
              type="button"
              onClick={() => onAendern(p.id, -1)}
              disabled={menge === 0}
              aria-label={`${label}: eins weniger`}
              className="grid size-10 place-items-center rounded-full border border-line bg-surface disabled:opacity-30"
            >
              <Minus className="size-4" />
            </button>
            <span className="tabular w-7 text-center text-lg font-bold" aria-live="polite">{menge}</span>
            <button
              type="button"
              onClick={() => onAendern(p.id, 1)}
              disabled={menge >= max}
              aria-label={`${label}: eins mehr`}
              className="grid size-10 place-items-center rounded-full bg-primary text-white disabled:opacity-30"
            >
              <Plus className="size-4" />
            </button>
          </div>
        </div>
      </div>
    </li>
  );
}

// Produktauswahl für Sammel-Link und „Bestellung ändern“: immer alle Katalogprodukte (Vollsortiment), Mengen 0–20.
// „bisher“ = Positionen der bestehenden Bestellung (nur beim Ändern). Sorten einer Gruppe stehen in einer Zeile mit Auswahl.
export function ProduktAuswahl({ korb, onAendern, bisher }: AuswahlProps) {
  return (
    <>
      <h2 className="sr-only">Produkte</h2>
      <ul className="mt-5 space-y-3">
        {auswahlEintraege(auswahlListe(bisher, true), true).map((e) => (
          <AuswahlZeile key={e.schluessel} eintrag={e} korb={korb} onAendern={onAendern} bisher={bisher} />
        ))}
      </ul>
    </>
  );
}

function RasterZeile({ eintrag, korb, onAendern, bisher }: AuswahlProps & { eintrag: AuswahlEintrag }) {
  const [wahl, setWahl] = useState(() => startSorte(eintrag, korb));
  const p = eintrag.produkte.find((v) => v.id === wahl) ?? eintrag.produkte[0];
  const m = korb[p.id] ?? 0;
  const gesamt = eintrag.produkte.reduce((s, v) => s + (korb[v.id] ?? 0), 0);
  const max = obergrenze(p, bisher, false);
  const label = eintrag.auswahlLabel ? `${eintrag.titel}, ${variantenName(p)}` : p.name;
  return (
    <li className={cn("rounded-feld border px-3 py-2", gesamt > 0 ? "border-primary bg-primary-soft/40" : "border-line")}>
      <div className="flex items-center gap-2">
        <span className="min-w-0 flex-1 text-fliess leading-tight">
          {eintrag.auswahlLabel ? eintrag.titel : p.name}
          {!imKatalog(p) && <span className="block text-xs text-ink-muted">nicht mehr im Sortiment</span>}
        </span>
        <button type="button" onClick={() => onAendern(p.id, -1)} disabled={m === 0} aria-label={`${label}: eins weniger`} className="grid size-9 place-items-center rounded-full border border-line bg-surface disabled:opacity-30">
          <Minus className="size-4" />
        </button>
        <span className="tabular w-6 text-center font-bold" aria-live="polite">{m}</span>
        <button type="button" onClick={() => onAendern(p.id, 1)} disabled={m >= max} aria-label={`${label}: eins mehr`} className="grid size-9 place-items-center rounded-full bg-primary text-white disabled:opacity-30">
          <Plus className="size-4" />
        </button>
      </div>
      {eintrag.auswahlLabel && <SortenWahl eintrag={eintrag} korb={korb} gewaehlt={p} onWahl={setWahl} klein />}
      <GewaehlteSorten eintrag={eintrag} korb={korb} />
    </li>
  );
}

// Kompakte Auswahl ohne Bilder für das Dashboard (Haustür-Erfassung, Bestellung bearbeiten).
export function ProduktRaster({ korb, onAendern, bisher }: AuswahlProps) {
  return (
    <ul className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {auswahlEintraege(auswahlListe(bisher, false), false).map((e) => (
        <RasterZeile key={e.schluessel} eintrag={e} korb={korb} onAendern={onAendern} bisher={bisher} />
      ))}
    </ul>
  );
}
