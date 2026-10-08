"use client";

import { useEffect, useRef, useState } from "react";
import { cn, euro, euroGanz, zahl } from "@/lib/utils";

function useHochzaehlen(ziel: number, dauer = 700) {
  const [wert, setWert] = useState(0);
  const vorher = useRef(0);

  useEffect(() => {
    const start = vorher.current;
    const reduziert = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Hintergrund-Tabs pausieren requestAnimationFrame – dann direkt den Endwert zeigen.
    if (reduziert || document.hidden || start === ziel) {
      vorher.current = ziel;
      setWert(ziel);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const schritt = (t: number) => {
      const p = Math.min(1, (t - t0) / dauer);
      const eased = 1 - Math.pow(1 - p, 3);
      const aktuell = start + (ziel - start) * eased;
      vorher.current = aktuell;
      setWert(aktuell);
      if (p < 1) raf = requestAnimationFrame(schritt);
    };
    raf = requestAnimationFrame(schritt);
    return () => cancelAnimationFrame(raf);
  }, [ziel, dauer]);

  return wert;
}

// Geldbeträge sind die Helden der Seite: tabellarische Ziffern, dezent hochgezählt.
// Screenreader bekommen immer den Endwert.
export function Betrag({
  wert,
  ganz = false,
  format = "euro",
  className,
}: {
  wert: number;
  ganz?: boolean;
  format?: "euro" | "zahl";
  className?: string;
}) {
  const anzeige = useHochzaehlen(wert);
  const fmt = (n: number) =>
    format === "zahl" ? zahl(Math.round(n)) : ganz ? euroGanz(n) : euro(n);
  return (
    <span className={cn("tabular whitespace-nowrap", className)}>
      <span aria-hidden>{fmt(anzeige)}</span>
      <span className="sr-only">{fmt(wert)}</span>
    </span>
  );
}
