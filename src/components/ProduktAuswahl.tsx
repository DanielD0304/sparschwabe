"use client";

import { Minus, Plus } from "lucide-react";
import { ProduktBild } from "@/components/ProduktBild";
import { getProdukt, imKatalog, KATALOG, nurKontaktperson } from "@/data/produkte";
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

const obergrenze = (p: Produkt, bisher: Korb | undefined, oeffentlich: boolean) => (bestellbar(p, oeffentlich) ? MAX_MENGE : Math.min(MAX_MENGE, bisher?.[p.id] ?? 0));

type AuswahlProps = { korb: Korb; onAendern: (id: string, delta: number) => void; bisher?: Korb };

// Produktauswahl für Sammel-Link und „Bestellung ändern“: immer alle Katalogprodukte (Vollsortiment), Mengen 0–20.
// „bisher“ = Positionen der bestehenden Bestellung (nur beim Ändern).
export function ProduktAuswahl({ korb, onAendern, bisher }: AuswahlProps) {
  return (
    <>
      <h2 className="sr-only">Produkte</h2>
      <ul className="mt-5 space-y-3">
        {auswahlListe(bisher, true).map((p) => {
          const menge = korb[p.id] ?? 0;
          const max = obergrenze(p, bisher, true);
          const gp = grundpreisText(p);
          return (
            <li key={p.id} className={cn("flex gap-3 rounded-card border bg-surface p-3 transition-colors", menge > 0 ? "border-primary" : "border-line")}>
              <ProduktBild produkt={p} sizes="(min-width: 640px) 128px, 96px" className="w-20 shrink-0 self-start rounded-feld min-[360px]:w-24 sm:w-32" />
              <div className="flex min-w-0 flex-1 flex-col">
                <p className="font-semibold leading-snug">{p.name}</p>
                <p className="mt-0.5 line-clamp-2 text-sm text-ink-muted">{bestellbar(p, true) ? p.kurzbeschreibung : imKatalog(p) ? "Bestellt nur die Kontaktperson der Gruppe – nur noch weniger möglich." : "Nicht mehr im Sortiment – nur noch weniger möglich."}</p>
                <p className="mt-0.5 text-xs text-ink-muted">{p.inhalt}{gp && ` · ${gp}`}</p>
                <div className="mt-auto flex items-end justify-between gap-2 pt-2">
                  <div>
                    <p className="tabular font-bold">{euro(p.vk)}</p>
                    <p className="tabular text-base font-bold text-money">+{euro(p.gruppenanteil)} für die Gruppe</p>
                  </div>
                  <div className="flex items-center gap-1" role="group" aria-label={`Menge ${p.name}`}>
                    <button
                      type="button"
                      onClick={() => onAendern(p.id, -1)}
                      disabled={menge === 0}
                      aria-label={`${p.name}: eins weniger`}
                      className="grid size-10 place-items-center rounded-full border border-line bg-surface disabled:opacity-30"
                    >
                      <Minus className="size-4" />
                    </button>
                    <span className="tabular w-7 text-center text-lg font-bold" aria-live="polite">{menge}</span>
                    <button
                      type="button"
                      onClick={() => onAendern(p.id, 1)}
                      disabled={menge >= max}
                      aria-label={`${p.name}: eins mehr`}
                      className="grid size-10 place-items-center rounded-full bg-primary text-white disabled:opacity-30"
                    >
                      <Plus className="size-4" />
                    </button>
                  </div>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}

// Kompakte Auswahl ohne Bilder für das Dashboard (Haustür-Erfassung, Bestellung bearbeiten).
export function ProduktRaster({ korb, onAendern, bisher }: AuswahlProps) {
  return (
    <ul className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {auswahlListe(bisher, false).map((p) => {
        const m = korb[p.id] ?? 0;
        const max = obergrenze(p, bisher, false);
        return (
          <li key={p.id} className={cn("flex items-center gap-2 rounded-feld border px-3 py-2", m > 0 ? "border-primary bg-primary-soft/40" : "border-line")}>
            <span className="min-w-0 flex-1 text-fliess leading-tight">
              {p.name}
              {!imKatalog(p) && <span className="block text-xs text-ink-muted">nicht mehr im Sortiment</span>}
            </span>
            <button type="button" onClick={() => onAendern(p.id, -1)} disabled={m === 0} aria-label={`${p.name}: eins weniger`} className="grid size-9 place-items-center rounded-full border border-line bg-surface disabled:opacity-30">
              <Minus className="size-4" />
            </button>
            <span className="tabular w-6 text-center font-bold" aria-live="polite">{m}</span>
            <button type="button" onClick={() => onAendern(p.id, 1)} disabled={m >= max} aria-label={`${p.name}: eins mehr`} className="grid size-9 place-items-center rounded-full bg-primary text-white disabled:opacity-30">
              <Plus className="size-4" />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
