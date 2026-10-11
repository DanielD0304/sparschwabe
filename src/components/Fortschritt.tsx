"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

export function Fortschritt({
  anteil,
  label,
  className,
  groesse = "md",
}: {
  anteil: number; // 0..1+, Werte über 1 = Ziel übertroffen
  label: string;
  className?: string;
  groesse?: "sm" | "md" | "lg";
}) {
  const [breite, setBreite] = useState(0);
  const ziel = Math.min(1, Math.max(0, anteil));
  useEffect(() => {
    const id = requestAnimationFrame(() => setBreite(ziel));
    return () => cancelAnimationFrame(id);
  }, [ziel]);

  const prozent = Math.round(anteil * 100);
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.min(100, prozent)}
      aria-valuetext={`${prozent} %`}
      className={cn(
        "relative w-full overflow-hidden rounded-full bg-sand-dark",
        groesse === "sm" && "h-2",
        groesse === "md" && "h-3.5",
        groesse === "lg" && "h-5",
        className,
      )}
    >
      {/* Verschieben statt Breite ändern: läuft auf der Grafikkarte, ohne Layout in jedem Bild (Ladezeit, Paket 17) */}
      <div
        className={cn(
          "h-full w-full rounded-full transition-transform duration-1000 ease-out will-change-transform",
          anteil >= 1 ? "bg-money" : "bg-primary",
        )}
        style={{ transform: `translateX(${(breite - 1) * 100}%)` }}
      />
    </div>
  );
}
