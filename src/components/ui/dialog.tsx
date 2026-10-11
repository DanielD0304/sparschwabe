"use client";

import { X } from "lucide-react";
import * as React from "react";
import { cn } from "@/lib/utils";
import { Button } from "./button";

// Modaler Dialog auf Basis von <dialog>: Der Browser hält den Fokus im Dialog, Esc schließt, der Rest der Seite ist inert.
// Nach dem Schließen springt der Fokus zurück auf das auslösende Element.
export function Dialog({
  offen,
  onSchliessen,
  titel,
  beschreibung,
  className,
  children,
}: {
  offen: boolean;
  onSchliessen: () => void;
  titel: string;
  beschreibung?: React.ReactNode;
  className?: string;
  children?: React.ReactNode;
}) {
  const ref = React.useRef<HTMLDialogElement>(null);
  const id = React.useId();
  React.useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (offen && !d.open) d.showModal();
    if (!offen && d.open) d.close();
  }, [offen]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={`${id}-titel`}
      aria-describedby={beschreibung ? `${id}-text` : undefined}
      onClose={onSchliessen}
      // Klick auf den abgedunkelten Hintergrund schließt
      onClick={(e) => e.target === ref.current && onSchliessen()}
      className={cn(
        "m-auto w-[calc(100%-2rem)] max-w-md rounded-card border border-line bg-surface p-0 text-ink shadow-xl backdrop:bg-ink/50",
        className,
      )}
    >
      {offen && (
        <div className="p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <h2 id={`${id}-titel`} className="text-xl font-bold">{titel}</h2>
            <Button variant="ghost" size="icon" className="-mr-2 -mt-1" onClick={onSchliessen} aria-label="Schließen">
              <X />
            </Button>
          </div>
          {beschreibung && <div id={`${id}-text`} className="mt-2 text-fliess text-ink-muted">{beschreibung}</div>}
          {children}
        </div>
      )}
    </dialog>
  );
}

// Rückfrage vor einer Aktion, die sich nicht rückgängig machen lässt (ersetzt window.confirm).
export function BestaetigungsDialog({
  offen,
  titel,
  text,
  bestaetigen,
  gefaehrlich = false,
  onBestaetigen,
  onAbbrechen,
}: {
  offen: boolean;
  titel: string;
  text?: React.ReactNode;
  bestaetigen: string;
  gefaehrlich?: boolean;
  onBestaetigen: () => void;
  onAbbrechen: () => void;
}) {
  return (
    <Dialog offen={offen} onSchliessen={onAbbrechen} titel={titel} beschreibung={text}>
      <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onAbbrechen} autoFocus>Abbrechen</Button>
        <Button variant={gefaehrlich ? "danger" : "primary"} onClick={onBestaetigen}>{bestaetigen}</Button>
      </div>
    </Dialog>
  );
}
