import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";
import * as React from "react";
import { cn } from "@/lib/utils";

type HinweisTon = "info" | "erfolg" | "warnung" | "fehler";

const TON: Record<HinweisTon, string> = {
  info: "border-primary/30 bg-primary-soft text-ink",
  erfolg: "border-money/30 bg-money-soft text-money",
  warnung: "border-warning/20 bg-warning-soft text-ink",
  fehler: "border-danger/30 bg-danger-soft text-danger",
};

const SYMBOL: Record<HinweisTon, React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>> = {
  info: Info,
  erfolg: CheckCircle2,
  warnung: AlertTriangle,
  fehler: XCircle,
};

// Kurzer Hinweis im Seitenfluss (Fehler nach dem Absenden, Erfolgsmeldung, Warnung).
// Fehler werden als „alert“ sofort vorgelesen, Erfolg als „status“; Info und Warnung sind normaler Text.
export function Hinweis({
  ton = "info",
  symbol = false,
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { ton?: HinweisTon; symbol?: boolean }) {
  const Symbol = SYMBOL[ton];
  const rolle = ton === "fehler" ? "alert" : ton === "erfolg" ? "status" : undefined;
  return (
    <div
      role={rolle}
      className={cn(
        "rounded-feld border p-3 text-fliess",
        ton === "fehler" && "font-medium",
        symbol && "flex items-start gap-2",
        TON[ton],
        className,
      )}
      {...props}
    >
      {symbol && <Symbol className="mt-0.5 size-[1.1em] shrink-0" aria-hidden />}
      {symbol ? <div className="min-w-0 flex-1">{children}</div> : children}
    </div>
  );
}
