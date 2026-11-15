import { Sparkles } from "lucide-react";
import Link from "next/link";
import { preisAb } from "@/data/produkte";
import type { Produkt } from "@/data/types";
import { grundpreisText } from "@/lib/berechnungen";
import { euro } from "@/lib/utils";
import { ProduktBild } from "./ProduktBild";
import { Badge } from "./ui/misc";

export function ProduktKarte({ produkt }: { produkt: Produkt }) {
  const grundpreis = grundpreisText(produkt);
  return (
    <Link
      href={`/produkte/${produkt.id}`}
      className="group flex flex-col overflow-hidden rounded-card border border-line bg-surface transition-shadow hover:shadow-lg"
    >
      <div className="overflow-hidden">
        <ProduktBild produkt={produkt} className="transition-transform duration-300 group-hover:scale-[1.03]" />
      </div>
      <div className="flex flex-1 flex-col p-5">
        <div className="flex flex-wrap items-center gap-2">
          <Badge>{produkt.kategorie}</Badge>
          {produkt.vereinsedition && (
            <Badge ton="primary">
              <Sparkles className="size-3.5" aria-hidden /> Vereinsedition
            </Badge>
          )}
        </div>
        <h3 className="mt-3 text-lg font-bold leading-snug group-hover:text-primary">{produkt.name}</h3>
        <p className="mt-1 flex-1 text-fliess text-ink-muted">{produkt.kurzbeschreibung}</p>
        <div className="mt-4 flex items-end justify-between gap-3 border-t border-line pt-4">
          <div>
            <div className="text-xs text-ink-muted">Verkaufspreis</div>
            <div className="tabular font-semibold">{preisAb(produkt) && "ab "}{euro(produkt.vk)}</div>
            <div className="tabular text-xs text-ink-muted">{produkt.inhalt}{grundpreis && ` · ${grundpreis}`}</div>
          </div>
          <div className="text-right">
            <div className="text-xs text-ink-muted">Bleibt bei euch</div>
            <div className="tabular font-display text-2xl font-bold text-money">{euro(produkt.gruppenanteil)}</div>
          </div>
        </div>
      </div>
    </Link>
  );
}
