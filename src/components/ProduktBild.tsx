import {
  Candy,
  Coffee,
  Droplets,
  Flame,
  Flower2,
  Footprints,
  Hexagon,
  Leaf,
  Mail,
  Milk,
  Sprout,
  UtensilsCrossed,
  type LucideIcon,
} from "lucide-react";
import Image from "next/image";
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
  kaffee: Coffee,
  pflanze: Sprout,
  blume: Flower2,
  schlappen: Footprints,
};

// Foto aus produkt.bilder (liegt unter public/produkte/, Format siehe README „Produktfotos“), sonst lokal generierter
// Platzhalter: Produktfarbe + Icon. „nr“ wählt das Foto (Galerie), „sizes“ die angezeigte Breite für das passende srcset.
export const BILD_BREITE = 1200;
export const BILD_HOEHE = 900; // 4:3

export function produktFotoAlt(produkt: Produkt, nr: number) {
  const anzahl = produkt.bilder?.length ?? 0;
  return anzahl > 1 ? `${produkt.name}, Foto ${nr + 1} von ${anzahl}` : produkt.name;
}

export function ProduktBild({
  produkt,
  nr = 0,
  sizes = "(min-width: 1024px) 30vw, (min-width: 640px) 50vw, 100vw",
  vorrang = false,
  className,
}: {
  produkt: Produkt;
  nr?: number;
  sizes?: string;
  vorrang?: boolean; // größtes Bild oben auf der Seite: sofort laden (LCP)
  className?: string;
}) {
  const foto = produkt.bilder?.[nr];
  if (foto) {
    return (
      <Image
        src={foto}
        alt={produktFotoAlt(produkt, nr)}
        width={BILD_BREITE}
        height={BILD_HOEHE}
        sizes={sizes}
        priority={vorrang}
        className={cn("block aspect-[4/3] h-auto w-full bg-sand object-cover", className)}
      />
    );
  }
  const Icon = ICONS[produkt.icon];
  const id = `pb-${produkt.id}`;
  return (
    <svg
      viewBox="0 0 400 300"
      role="img"
      aria-label={`Symbolbild: ${produkt.name}`}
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
