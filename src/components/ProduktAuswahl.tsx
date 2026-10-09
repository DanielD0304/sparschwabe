"use client";

import { Minus, Plus } from "lucide-react";
import { ProduktBild } from "@/components/ProduktBild";
import { PRODUKTE } from "@/data/produkte";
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

// Produktauswahl für Sammel-Link und „Bestellung ändern“: immer alle Produkte (Vollsortiment), Mengen 0–20.
export function ProduktAuswahl({ korb, onAendern }: { korb: Korb; onAendern: (id: string, delta: number) => void }) {
  return (
    <>
      <h2 className="sr-only">Produkte</h2>
      <ul className="mt-5 space-y-3">
        {PRODUKTE.map((p) => {
          const menge = korb[p.id] ?? 0;
          return (
            <li key={p.id} className={cn("flex gap-3 rounded-2xl border bg-surface p-3 transition-colors", menge > 0 ? "border-primary" : "border-line")}>
              <ProduktBild produkt={p} className="w-20 shrink-0 self-start rounded-xl min-[360px]:w-24 sm:w-32" />
              <div className="flex min-w-0 flex-1 flex-col">
                <p className="font-semibold leading-snug">{p.name}</p>
                <p className="mt-0.5 line-clamp-2 text-sm text-ink-muted">{p.kurzbeschreibung}</p>
                <div className="mt-auto flex items-end justify-between gap-2 pt-2">
                  <div>
                    <p className="tabular font-bold">{euro(p.vk)}</p>
                    <p className="tabular text-xs font-semibold text-money">+{euro(p.gruppenanteil)} für die Gruppe</p>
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
                      disabled={menge >= MAX_MENGE}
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
export function ProduktRaster({ korb, onAendern }: { korb: Korb; onAendern: (id: string, delta: number) => void }) {
  return (
    <ul className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {PRODUKTE.map((p) => {
        const m = korb[p.id] ?? 0;
        return (
          <li key={p.id} className={cn("flex items-center gap-2 rounded-xl border px-3 py-2", m > 0 ? "border-primary bg-primary-soft/40" : "border-line")}>
            <span className="min-w-0 flex-1 text-[15px] leading-tight">{p.name}</span>
            <button type="button" onClick={() => onAendern(p.id, -1)} disabled={m === 0} aria-label={`${p.name}: eins weniger`} className="grid size-9 place-items-center rounded-full border border-line bg-surface disabled:opacity-30">
              <Minus className="size-4" />
            </button>
            <span className="tabular w-6 text-center font-bold" aria-live="polite">{m}</span>
            <button type="button" onClick={() => onAendern(p.id, 1)} disabled={m >= MAX_MENGE} aria-label={`${p.name}: eins mehr`} className="grid size-9 place-items-center rounded-full bg-primary text-white disabled:opacity-30">
              <Plus className="size-4" />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
