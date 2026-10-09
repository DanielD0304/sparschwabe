"use client";

import { Check, Copy, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { absolut } from "@/components/SammelLinkBox";
import { Card } from "@/components/ui/misc";
import { Leerzustand } from "@/components/ui/zustaende";
import type { Aktion } from "@/data/types";
import type { AktionKennzahlen } from "@/lib/berechnungen";
import { euro, zahl } from "@/lib/utils";

// Alle, die sich über den Mitmachen-Link eingetragen haben – mit persönlichem Link zum Weitergeben.
export function TeamListe({ aktion, k }: { aktion: Aktion; k: AktionKennzahlen }) {
  const [basis, setBasis] = useState("");
  const [kopiert, setKopiert] = useState<string | null>(null);
  useEffect(() => setBasis(absolut("")), []);
  const werte = new Map(k.proTeilnehmer.map((t) => [t.teilnehmerId, t]));
  const liste = [...aktion.teilnehmer].sort((a, b) => a.name.localeCompare(b.name, "de", { numeric: true }));

  const kopieren = async (id: string, schluessel: string) => {
    try {
      await navigator.clipboard.writeText(`${basis}/s/${aktion.code}?t=${encodeURIComponent(schluessel)}`);
      setKopiert(id);
      setTimeout(() => setKopiert(null), 2000);
    } catch {
      setKopiert(null);
    }
  };

  return (
    <Card>
      <h2 className="flex items-center gap-2 text-xl font-bold"><Users className="size-5 text-primary" aria-hidden /> Teilnehmende ({liste.length})</h2>
      <p className="mt-1 text-sm text-ink-muted">Jede:r hat einen persönlichen Bestell-Link – Bestellungen darüber werden automatisch zugeordnet.</p>
      {liste.length === 0 ? (
        <Leerzustand
          className="mt-4"
          titel="Noch niemand eingetragen"
          text="Schickt den Mitmachen-Link in eure Gruppe. Sobald sich jemand einträgt, erscheint der Name hier."
        />
      ) : (
        <ul className="mt-4 divide-y divide-line">
          {liste.map((t) => {
            const w = werte.get(t.id);
            return (
              <li key={t.id} className="flex items-center gap-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{t.name}</p>
                  <p className="tabular text-sm text-ink-muted">
                    {zahl(w?.artikel ?? 0)} Artikel · <span className="text-money">{euro(w?.gruppenanteil ?? 0)}</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => kopieren(t.id, t.schluessel)}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-sm font-semibold hover:bg-sand"
                  aria-label={`Persönlichen Link von ${t.name} kopieren`}
                >
                  {kopiert === t.id ? <><Check className="size-4 text-money" aria-hidden /> Kopiert</> : <><Copy className="size-4" aria-hidden /> Link</>}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
