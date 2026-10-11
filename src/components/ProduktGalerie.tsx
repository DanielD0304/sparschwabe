"use client";

import { useState } from "react";
import type { Produkt } from "@/data/types";
import { cn } from "@/lib/utils";
import { ProduktBild } from "./ProduktBild";

// Galerie für die Produktseite: großes Bild und darunter Vorschaubilder zum Umschalten.
// Mit höchstens einem Foto (oder ohne, dann Symbolbild) nur das Bild selbst.
export function ProduktGalerie({ produkt }: { produkt: Produkt }) {
  const [nr, setNr] = useState(0);
  const anzahl = produkt.bilder?.length ?? 0;
  const gross = <ProduktBild produkt={produkt} nr={nr} vorrang sizes="(min-width: 1024px) 560px, 100vw" />;

  if (anzahl <= 1) return <div className="overflow-hidden rounded-card border border-line">{gross}</div>;

  return (
    <div>
      <div className="overflow-hidden rounded-card border border-line" aria-live="polite">
        {gross}
      </div>
      <ul className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-5" aria-label="Fotos">
        {produkt.bilder!.map((_, i) => (
          <li key={i}>
            <button
              type="button"
              onClick={() => setNr(i)}
              aria-label={`Foto ${i + 1} von ${anzahl} zeigen`}
              aria-pressed={i === nr}
              className={cn(
                "block w-full overflow-hidden rounded-feld border-2 transition-colors",
                i === nr ? "border-primary" : "border-line hover:border-ink-muted",
              )}
            >
              <ProduktBild produkt={produkt} nr={i} sizes="120px" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
