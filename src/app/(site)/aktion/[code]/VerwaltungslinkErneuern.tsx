"use client";

import { KeyRound, Loader2, RefreshCw } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { Aktion } from "@/data/types";
import { apiSenden } from "@/lib/useApi";

// Verwaltungslink weitergeleitet oder in falschen Händen? Erneuern sperrt den alten sofort; der neue kommt auch per Mail.
export function VerwaltungslinkErneuern({ aktion, token, onNeu }: { aktion: Aktion; token: string | null; onNeu: (token: string) => void }) {
  const [frage, setFrage] = useState(false);
  const [sendet, setSendet] = useState(false);
  const [meldung, setMeldung] = useState<{ ok: boolean; text: string } | null>(null);

  const erneuern = async () => {
    setSendet(true);
    setMeldung(null);
    try {
      const { token: neu } = await apiSenden<{ token: string }>(`/api/aktionen/${aktion.code}/verwaltungslink`, "POST", { k: token });
      onNeu(neu);
      setMeldung({ ok: true, text: `Neuer Link aktiv – der alte funktioniert nicht mehr. Wir haben ihn an ${aktion.kontakt.email} geschickt. Bitte neues Lesezeichen setzen.` });
    } catch (e) {
      setMeldung({ ok: false, text: e instanceof Error ? e.message : "Das hat nicht geklappt." });
    } finally {
      setSendet(false);
      setFrage(false);
    }
  };

  return (
    <div className="mt-10 rounded-[var(--radius-card)] border border-dashed border-line p-4" aria-live="polite">
      <div className="flex flex-wrap items-center gap-3">
        <KeyRound className="size-5 shrink-0 text-ink-muted" aria-hidden />
        <p className="min-w-0 flex-1 text-[15px]">
          <strong>Verwaltungslink weitergeleitet?</strong> Erneuern sperrt den bisherigen Link sofort. Den neuen schicken wir an {aktion.kontakt.email}.
        </p>
        {!frage ? (
          <Button size="sm" variant="secondary" onClick={() => setFrage(true)}><RefreshCw /> Verwaltungslink erneuern</Button>
        ) : (
          <div className="flex gap-2">
            <Button size="sm" disabled={sendet} onClick={erneuern}>{sendet ? <Loader2 className="animate-spin" /> : <RefreshCw />} Ja, alten Link sperren</Button>
            <Button size="sm" variant="ghost" onClick={() => setFrage(false)}>Abbrechen</Button>
          </div>
        )}
      </div>
      {meldung && <p role={meldung.ok ? "status" : "alert"} className={meldung.ok ? "mt-3 text-sm font-semibold text-money" : "mt-3 text-sm font-semibold text-danger"}>{meldung.text}</p>}
    </div>
  );
}
