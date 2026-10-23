"use client";

import { Check, Loader2, Rocket } from "lucide-react";
import { useState } from "react";
import { Fortschritt } from "@/components/Fortschritt";
import { Card } from "@/components/ui/misc";
import { Hinweis } from "@/components/ui/hinweis";
import type { Aktion, StartSchritt } from "@/data/types";
import type { StartAssistent as StartAssistentDaten } from "@/lib/startAssistent";
import { cn, datum } from "@/lib/utils";
import { apiSenden } from "@/lib/useApi";

type Ziel = "materialien" | "team" | "bestellungen" | "lieferadresse";

const TEXT: Record<StartSchritt, { titel: string; text: (a: Aktion) => string; ziel: Ziel; zielLabel: string }> = {
  team: {
    titel: "Team informieren",
    text: (a) => (a.typ === "verein" ? "Erzählt Mitgliedern und Familien von der Aktion – mit Infobrief, Plakat oder der WhatsApp-Vorlage." : "Erzählt Klasse und Eltern von der Aktion – mit Elternbrief, Plakat oder der WhatsApp-Vorlage."),
    ziel: "materialien",
    zielLabel: "Vorlagen öffnen",
  },
  mitmachen: {
    titel: "Gruppen-Link teilen",
    text: () => "In die Klassen- oder Mannschaftsgruppe schicken: Jede:r trägt sich ein und bekommt einen persönlichen Bestell-Link. Hakt sich ab, sobald sich jemand eingetragen hat.",
    ziel: "team",
    zielLabel: "Zum Gruppen-Link",
  },
  ersteBestellung: {
    titel: "Erste Bestellung",
    text: () => "Über einen persönlichen Link oder an der Haustür. Hakt sich von selbst ab, sobald die erste Bestellung bestätigt ist.",
    ziel: "bestellungen",
    zielLabel: "Bestellung eintragen",
  },
  sammellink: {
    titel: "Persönliche Links an die Familien",
    text: () => "Jede:r schickt den eigenen Bestell-Link an Familie und Freunde – Oma, Opa und Nachbarn bestellen dann selbst. Hakt sich bei der ersten Online-Bestellung ab.",
    ziel: "team",
    zielLabel: "Zur Teamliste",
  },
  lieferadresse: {
    titel: "Lieferadresse eintragen",
    text: (a) => `Wohin wir alles in einer Lieferung bringen. Bitte bis zum Bestellschluss am ${datum(a.endDatum)}.`,
    ziel: "lieferadresse",
    zielLabel: "Adresse eintragen",
  },
};

// Checkliste für die ersten Tage (Paket 14). Haken setzt nur die Kontaktperson über den Verwaltungslink; der Server speichert sie.
export function StartAssistent({
  aktion,
  daten,
  token,
  onGeaendert,
  onZiel,
}: {
  aktion: Aktion;
  daten: StartAssistentDaten;
  token: string | null;
  onGeaendert: () => Promise<void> | void;
  onZiel: (ziel: Ziel) => void;
}) {
  const [sendet, setSendet] = useState<StartSchritt | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const fertig = daten.erledigt === daten.gesamt;

  const umschalten = async (schritt: StartSchritt, erledigt: boolean) => {
    setSendet(schritt);
    setFehler(null);
    try {
      await apiSenden(`/api/aktionen/${aktion.code}/start`, "POST", { k: token, schritt, erledigt });
      await onGeaendert();
    } catch (e) {
      setFehler(e instanceof Error ? e.message : "Das hat nicht geklappt.");
    } finally {
      setSendet(null);
    }
  };

  return (
    <Card className={cn("mb-6", !fertig && "border-2 border-primary/30")}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-bold"><Rocket className="size-5 text-primary" aria-hidden /> So startet ihr gut</h2>
          <p className="mt-1 text-fliess text-ink-muted">
            {fertig ? "Alles erledigt – jetzt heißt es: weitersagen und sammeln!" : "Fünf Schritte für einen guten Start. Euer Fortschritt wird gespeichert."}
          </p>
        </div>
        <p className="tabular text-sm font-semibold">{daten.erledigt} von {daten.gesamt} erledigt</p>
      </div>
      <Fortschritt anteil={daten.erledigt / daten.gesamt} groesse="sm" label="Fortschritt Start-Assistent" className="mt-3" />
      {fehler && <Hinweis ton="fehler" className="mt-3">{fehler}</Hinweis>}
      <ol className="mt-4 divide-y divide-line">
        {daten.schritte.map((s) => {
          const t = TEXT[s.id];
          const bedienbar = s.abhakbar && daten.aenderbar && sendet === null;
          return (
            <li key={s.id} className="flex items-start gap-3 py-3">
              <button
                type="button"
                role="checkbox"
                aria-checked={s.erledigt}
                aria-label={`${t.titel}${s.automatisch ? " (hakt sich von selbst ab)" : ""}`}
                disabled={!bedienbar}
                onClick={() => umschalten(s.id, !s.erledigt)}
                className={cn(
                  "mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg border-2 transition-colors",
                  s.erledigt ? "border-money bg-money text-white" : "border-line bg-white",
                  bedienbar ? "cursor-pointer hover:border-money" : "cursor-default",
                  !s.abhakbar && !s.erledigt && "border-dashed",
                )}
              >
                {sendet === s.id ? <Loader2 className="size-4 animate-spin text-ink-muted" aria-hidden /> : s.erledigt && <Check className="size-4" strokeWidth={3} aria-hidden />}
              </button>
              <div className="min-w-0 flex-1">
                <p className={cn("font-semibold", s.erledigt && "text-ink-muted line-through decoration-1")}>{t.titel}</p>
                <p className="text-sm text-ink-muted">{t.text(aktion)}</p>
                {!s.erledigt && (
                  <button type="button" onClick={() => onZiel(t.ziel)} className="mt-1 text-sm font-semibold text-primary hover:underline">
                    {t.zielLabel} →
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      {!daten.aenderbar && <p className="mt-2 text-sm text-ink-muted">Abhaken kann nur die Kontaktperson über den Verwaltungslink.</p>}
    </Card>
  );
}
