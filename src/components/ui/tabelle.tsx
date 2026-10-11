import * as React from "react";
import { cn } from "@/lib/utils";

// Tabelle im Rahmen mit waagerechtem Scrollen (schmale Bildschirme). Der Rahmen ist ein beschrifteter Bereich und per
// Tab erreichbar, damit sich breite Tabellen auch mit der Tastatur scrollen lassen (WCAG 2.1.1, axe „scrollable-region-focusable“).
// „beschriftung“ ist zugleich die (unsichtbare) Tabellenüberschrift für Screenreader.
export function Tabelle({
  beschriftung,
  className,
  rahmenClassName,
  ohneRahmen = false,
  children,
}: {
  beschriftung: string;
  className?: string; // für die Tabelle, z. B. min-w-[40rem] oder text-sm
  rahmenClassName?: string;
  ohneRahmen?: boolean; // nur Scrollbereich, ohne Rand und Fläche (z. B. innerhalb einer Karte)
  children: React.ReactNode;
}) {
  return (
    <div
      role="region"
      aria-label={beschriftung}
      tabIndex={0}
      className={cn(
        "relative overflow-x-auto print:overflow-visible",
        !ohneRahmen && "rounded-feld border border-line bg-surface print:rounded-none print:border-0",
        rahmenClassName,
      )}
    >
      <table className={cn("w-full text-left text-fliess", className)}>
        <caption className="sr-only">{beschriftung}</caption>
        {children}
      </table>
    </div>
  );
}

// Einheitliche Kopfzeile und Zellen, damit alle Tabellen gleich aussehen
export const tabellenKopf = "border-b border-line bg-sand/60 text-sm";
export const tabellenZeile = "border-b border-line last:border-b-0";
