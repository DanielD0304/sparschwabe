import { AlertTriangle, Inbox } from "lucide-react";
import * as React from "react";
import { cn } from "@/lib/utils";

export function Leerzustand({
  titel,
  text,
  aktion,
  className,
}: {
  titel: string;
  text?: React.ReactNode;
  aktion?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center rounded-card border border-dashed border-line bg-sand/40 px-6 py-10 text-center", className)}>
      <Inbox className="size-8 text-ink-muted" aria-hidden />
      <p className="mt-3 font-semibold">{titel}</p>
      {text && <p className="mt-1 max-w-sm text-sm text-ink-muted">{text}</p>}
      {aktion && <div className="mt-4">{aktion}</div>}
    </div>
  );
}

export function Fehlerzustand({
  titel = "Das hat nicht geklappt",
  text,
  aktion,
  className,
}: {
  titel?: string;
  text?: React.ReactNode;
  aktion?: React.ReactNode;
  className?: string;
}) {
  return (
    <div role="alert" className={cn("flex flex-col items-center rounded-card border border-danger/30 bg-danger-soft px-6 py-10 text-center", className)}>
      <AlertTriangle className="size-8 text-danger" aria-hidden />
      <p className="mt-3 font-semibold">{titel}</p>
      {text && <p className="mt-1 max-w-sm text-sm text-ink-muted">{text}</p>}
      {aktion && <div className="mt-4">{aktion}</div>}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("animate-pulse rounded-feld bg-sand-dark/60", className)} />;
}

export function Ladezustand({ zeilen = 3, className }: { zeilen?: number; className?: string }) {
  return (
    <div role="status" aria-live="polite" className={cn("space-y-3", className)}>
      <span className="sr-only">Wird geladen …</span>
      {Array.from({ length: zeilen }, (_, i) => (
        <Skeleton key={i} className={cn("h-14", i === 0 && "h-24")} />
      ))}
    </div>
  );
}
