import { useMemo } from "react";
import { qrMatrix, qrPfad } from "@/lib/qr";
import { cn } from "@/lib/utils";

const RAND = 4; // Ruhezone in Modulen, damit Handykameras den Code sicher finden

// QR-Code als SVG: scharf in jeder Druckgröße, schwarz auf weiß (auch in Schwarz-Weiß-Drucken lesbar).
export function QrCode({ wert, label, className }: { wert: string; label: string; className?: string }) {
  const { pfad, groesse } = useMemo(() => {
    const m = qrMatrix(wert);
    return { pfad: qrPfad(m, RAND), groesse: m.length + 2 * RAND };
  }, [wert]);
  return (
    <svg
      viewBox={`0 0 ${groesse} ${groesse}`}
      role="img"
      aria-label={label}
      shapeRendering="crispEdges"
      className={cn("druck-farbe block bg-white", className)}
      data-qr={wert}
    >
      <rect width={groesse} height={groesse} fill="#fff" />
      <path d={pfad} fill="#000" />
    </svg>
  );
}
