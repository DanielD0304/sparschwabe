import { cn, datum, euro, euroGanz } from "@/lib/utils";

// Zielbalken für Druckmaterial: Rahmen mit Vierteln zum Ausmalen, gefüllt bis zum Stand beim Drucken.
// Alle Maße in em – die Schriftgröße des Elternelements bestimmt die Größe (Brief, Flyer A5, Plakat A3).
export function ZielBalken({ ziel, erreicht, stand, ausmalen, className }: { ziel: number; erreicht: number; stand: string; ausmalen?: boolean; className?: string }) {
  const anteil = ziel > 0 ? Math.min(1, Math.max(0, erreicht / ziel)) : 0;
  const viertel = [0.25, 0.5, 0.75];
  return (
    <div className={cn("druck-farbe", className)}>
      <p className="flex items-baseline justify-between gap-[0.5em] font-bold">
        <span>Unser Ziel</span>
        <span className="tabular font-display text-[1.6em] leading-none">{euroGanz(ziel)}</span>
      </p>
      <div
        role="img"
        aria-label={`Zielbalken: ${euro(erreicht)} von ${euroGanz(ziel)} gesammelt`}
        className="relative mt-[0.4em] h-[2.2em] overflow-hidden rounded-[0.5em] border-[0.15em] border-ink bg-white"
      >
        <div className="absolute inset-y-0 left-0 bg-primary" style={{ width: `${anteil * 100}%` }} />
        {viertel.map((v) => (
          <div key={v} className="absolute inset-y-0 border-l-[0.1em] border-dashed border-ink/70" style={{ left: `${v * 100}%` }} />
        ))}
      </div>
      <div className="tabular relative mt-[0.25em] h-[1.2em] text-[0.8em] text-ink-muted">
        {[0, ...viertel, 1].map((v) => (
          <span
            key={v}
            className="absolute top-0"
            style={v === 0 ? { left: 0 } : v === 1 ? { right: 0 } : { left: `${v * 100}%`, transform: "translateX(-50%)" }}
          >
            {euroGanz(Math.round(ziel * v))}
          </span>
        ))}
      </div>
      <p className="mt-[0.3em] text-[0.85em]">
        {erreicht > 0 ? <>Stand {datum(stand)}: <strong className="tabular">{euro(erreicht)}</strong> gesammelt.</> : "Noch ist der Balken leer – hilf uns, ihn zu füllen!"}
        {ausmalen && " Malt den Balken aus, wenn neue Bestellungen dazukommen."}
      </p>
    </div>
  );
}
