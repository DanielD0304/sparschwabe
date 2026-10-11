"use client";

import { useEffect, useState } from "react";
import { restzeit } from "@/lib/berechnungen";
import { cn } from "@/lib/utils";

export function Countdown({ ende, className }: { ende: string; className?: string }) {
  const [jetzt, setJetzt] = useState<number | null>(null);
  useEffect(() => {
    setJetzt(Date.now());
    const id = setInterval(() => setJetzt(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  if (jetzt === null) return <div className={cn("h-16", className)} aria-hidden />;
  const r = restzeit(ende, jetzt);
  if (r.abgelaufen) {
    return <p className={cn("font-semibold text-ink-muted", className)}>Verkaufszeitraum beendet</p>;
  }
  const teile = [
    { wert: r.tage, label: "Tage" },
    { wert: r.stunden, label: "Std." },
    { wert: r.minuten, label: "Min." },
    { wert: r.sekunden, label: "Sek." },
  ];
  return (
    <div className={cn("flex gap-2", className)} aria-label={`Noch ${r.tage} Tage und ${r.stunden} Stunden`} role="timer">
      {teile.map((t) => (
        <div key={t.label} className="min-w-14 rounded-feld bg-sand px-2 py-2 text-center" aria-hidden>
          <div className="tabular font-display text-2xl font-bold leading-none">{String(t.wert).padStart(2, "0")}</div>
          <div className="mt-1 text-xs text-ink-muted">{t.label}</div>
        </div>
      ))}
    </div>
  );
}
