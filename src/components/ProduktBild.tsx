import {
  Candy,
  Droplets,
  Flame,
  Footprints,
  Hexagon,
  Leaf,
  Mail,
  Milk,
  UtensilsCrossed,
  type LucideIcon,
} from "lucide-react";
import type { Produkt, ProduktIcon } from "@/data/types";
import { cn } from "@/lib/utils";

const ICONS: Record<ProduktIcon, LucideIcon> = {
  socken: Footprints,
  gewuerz: Leaf,
  kerze: Flame,
  tuch: UtensilsCrossed,
  seife: Droplets,
  honig: Hexagon,
  schokolade: Candy,
  flasche: Milk,
  karten: Mail,
};

// Lokal generierter Platzhalter: Produktfarbe + Icon, keine Fotos, keine Hotlinks.
export function ProduktBild({ produkt, className }: { produkt: Produkt; className?: string }) {
  const Icon = ICONS[produkt.icon];
  const id = `pb-${produkt.id}`;
  return (
    <svg
      viewBox="0 0 400 300"
      role="img"
      aria-label={`Platzhalterbild: ${produkt.name}`}
      className={cn("block h-auto w-full", className)}
      preserveAspectRatio="xMidYMid slice"
    >
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={produkt.farbe} stopOpacity="0.16" />
          <stop offset="1" stopColor={produkt.farbe} stopOpacity="0.32" />
        </linearGradient>
      </defs>
      <rect width="400" height="300" fill="#fbf6ef" />
      <rect width="400" height="300" fill={`url(#${id})`} />
      <circle cx="330" cy="40" r="90" fill={produkt.farbe} opacity="0.12" />
      <circle cx="60" cy="270" r="70" fill={produkt.farbe} opacity="0.1" />
      <circle cx="200" cy="150" r="78" fill={produkt.farbe} />
      <Icon x={152} y={102} width={96} height={96} color="#ffffff" strokeWidth={1.6} />
    </svg>
  );
}
