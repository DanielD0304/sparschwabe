"use client";

import { Sparkles } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ProduktKarte } from "@/components/ProduktKarte";
import { Button } from "@/components/ui/button";
import { Container } from "@/components/ui/misc";
import { Leerzustand } from "@/components/ui/zustaende";
import { KATEGORIEN, KATALOG_ANZEIGE } from "@/data/produkte";
import type { Kategorie } from "@/data/types";
import { cn } from "@/lib/utils";

export function Katalog() {
  const params = useSearchParams();
  const router = useRouter();
  const pfad = usePathname();
  const kategorie = params.get("kategorie") as Kategorie | null;
  const nurEdition = params.get("edition") === "1";

  const setze = (k: Kategorie | null, edition: boolean) => {
    const p = new URLSearchParams();
    if (k) p.set("kategorie", k);
    if (edition) p.set("edition", "1");
    const q = p.toString();
    router.replace(q ? `${pfad}?${q}` : pfad, { scroll: false });
  };

  const liste = KATALOG_ANZEIGE.filter(
    (p) => (!kategorie || p.kategorie === kategorie) && (!nurEdition || p.vereinsedition),
  );

  const chip = (aktiv: boolean) =>
    cn(
      "shrink-0 rounded-full border px-4 py-2 text-fliess font-semibold transition-colors",
      aktiv ? "border-ink bg-ink text-white" : "border-line bg-surface hover:bg-sand",
    );

  return (
    <Container className="py-10 sm:py-14">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div role="group" aria-label="Nach Kategorie filtern" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
          <button type="button" className={chip(!kategorie)} aria-pressed={!kategorie} onClick={() => setze(null, nurEdition)}>
            Alle
          </button>
          {KATEGORIEN.map((k) => (
            <button key={k} type="button" className={chip(kategorie === k)} aria-pressed={kategorie === k} onClick={() => setze(k, nurEdition)}>
              {k}
            </button>
          ))}
        </div>
        <button
          type="button"
          aria-pressed={nurEdition}
          onClick={() => setze(kategorie, !nurEdition)}
          className={cn(chip(nurEdition), "inline-flex items-center gap-2 self-start", nurEdition && "border-primary bg-primary")}
        >
          <Sparkles className="size-4" aria-hidden /> Nur mit Vereinsedition
        </button>
      </div>

      <p className="mt-6 text-sm text-ink-muted" aria-live="polite">
        {liste.length} {liste.length === 1 ? "Produkt" : "Produkte"}
      </p>

      {liste.length === 0 ? (
        <Leerzustand
          className="mt-4"
          titel="Keine Produkte für diese Auswahl"
          text="In dieser Kategorie gibt es kein Produkt mit Vereinsedition."
          aktion={<Button variant="secondary" onClick={() => setze(null, false)}>Filter zurücksetzen</Button>}
        />
      ) : (
        <div className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {liste.map((p) => (
            <ProduktKarte key={p.id} produkt={p} />
          ))}
        </div>
      )}
    </Container>
  );
}
