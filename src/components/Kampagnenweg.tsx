"use client";

import { Check, Crown, Flag, Lock, MoveUpRight, Trophy } from "lucide-react";
import { useState } from "react";
import { SPUR_LABEL, SPUREN, type Kampagne, type Spur, type WegStufe } from "@/data/types";
import type { StufenStand, WegStand } from "@/lib/berechnungen";
import { cn, datum, euro, zahl } from "@/lib/utils";
import { Fortschritt } from "./Fortschritt";

// Farben wie im Finanzplan (Tab „Kampagnenweg“), Text jeweils mit AA-Kontrast.
const FARBE: Record<Spur, { flaeche: string; rand: string; text: string; punkt: string }> = {
  kasse: { flaeche: "bg-spur-kasse-soft", rand: "border-spur-kasse", text: "text-spur-kasse-text", punkt: "bg-spur-kasse" },
  service: { flaeche: "bg-spur-service-soft", rand: "border-spur-service", text: "text-spur-service-text", punkt: "bg-spur-service" },
  erlebnis: { flaeche: "bg-spur-erlebnis-soft", rand: "border-spur-erlebnis", text: "text-spur-erlebnis-text", punkt: "bg-spur-erlebnis" },
};

type Props = {
  kampagne: Kampagne;
  stand?: WegStand | null; // ohne Stand: reine Vorschau (Startseite, Admin)
  onWaehlen?: (abArtikeln: number, spur: Spur) => void;
  kompakt?: boolean; // nur Ziel + erste Stufen (Startseite)
  kostenZeigen?: boolean; // intern: was kostet uns welche Belohnung
};

export function KampagnenwegBrett({ kampagne, stand, onWaehlen, kompakt = false, kostenZeigen = false }: Props) {
  const [vorauswahl, setVorauswahl] = useState<{ ab: number; spur: Spur } | null>(null);
  const alle = [...kampagne.stufen].sort((a, b) => a.abArtikeln - b.abArtikeln);
  const sichtbar = kompakt ? alle.slice(0, 3) : alle;
  const ausgeblendet = alle.length - sichtbar.length;
  const standVon = (st: WegStufe): StufenStand | undefined => stand?.stufen.find((s) => s.stufe.abArtikeln === st.abArtikeln);

  return (
    <div>
      {/* Spurköpfe */}
      <div className="grid grid-cols-[2.25rem_repeat(3,minmax(0,1fr))] gap-1 sm:grid-cols-[3.5rem_repeat(3,minmax(0,1fr))] sm:gap-2">
        <span />
        {SPUREN.map((sp) => (
          <div key={sp} className={cn("rounded-lg px-1 py-1.5 text-center text-xs font-bold sm:text-sm", FARBE[sp].flaeche, FARBE[sp].text)}>
            {SPUR_LABEL[sp]}
          </div>
        ))}
      </div>

      <ol className="mt-1.5 space-y-1.5 sm:mt-2 sm:space-y-2" aria-label={`${kampagne.name}: Stufen von oben (Ziel) nach unten (Start)`}>
        {/* Ziel oben */}
        <li
          className={cn(
            "flex items-center gap-3 rounded-feld border-2 px-3 py-3 sm:px-4",
            stand?.zielErreicht ? "border-money bg-money-soft" : "border-gold-dunkel bg-gold-flaeche",
          )}
        >
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-gold-dunkel text-white" aria-hidden>
            {stand?.zielErreicht ? <Check className="size-5" strokeWidth={3} /> : <Trophy className="size-5" />}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold uppercase tracking-wider text-gold-text">
              Ziel · {zahl(kampagne.ziel.abArtikeln)} Artikel {stand?.zielErreicht && "· erreicht"}
            </p>
            <p className="font-display text-lg font-bold leading-tight">{kampagne.ziel.titel}</p>
            <p className="text-xs text-ink-muted">Alle Wege enden hier{kostenZeigen && ` · Kosten ${euro(kampagne.ziel.kosten)}`}</p>
          </div>
        </li>

        {kompakt && ausgeblendet > 0 && (
          <li className="py-1 text-center text-sm text-ink-muted">… {ausgeblendet} weitere Stufen …</li>
        )}

        {/* Stufen: oben die höchste */}
        {[...(kompakt ? sichtbar : alle)].reverse().map((st) => {
          const s = standVon(st);
          const istNaechste = stand?.naechsteSchwelle && !stand.naechsteSchwelle.istZiel && stand.naechsteSchwelle.abArtikeln === st.abArtikeln;
          return (
            <li key={st.abArtikeln} className="grid grid-cols-[2.25rem_repeat(3,minmax(0,1fr))] gap-1 sm:grid-cols-[3.5rem_repeat(3,minmax(0,1fr))] sm:gap-2">
              <div className="flex flex-col items-center justify-center">
                <span
                  className={cn(
                    "tabular grid size-9 place-items-center rounded-full text-xs font-bold sm:size-11 sm:text-sm",
                    s?.erreicht ? "bg-ink text-white" : "border-2 border-dashed border-line bg-surface text-ink-muted",
                  )}
                  title={`ab ${st.abArtikeln} Artikeln`}
                >
                  {st.abArtikeln}
                </span>
                {istNaechste && stand?.naechsteSchwelle && (
                  <span className="tabular mt-0.5 text-center text-[10px] font-semibold leading-tight text-primary">noch {stand.naechsteSchwelle.fehlen}</span>
                )}
              </div>
              {SPUREN.map((sp) => (
                <Feld
                  key={sp}
                  stufe={st}
                  spur={sp}
                  s={s}
                  vorschau={!stand}
                  kostenZeigen={kostenZeigen}
                  kannWaehlen={!!onWaehlen}
                  vorausgewaehlt={vorauswahl?.ab === st.abArtikeln && vorauswahl.spur === sp}
                  onVorauswahl={() => setVorauswahl({ ab: st.abArtikeln, spur: sp })}
                  onAbbrechen={() => setVorauswahl(null)}
                  onBestaetigen={() => { onWaehlen?.(st.abArtikeln, sp); setVorauswahl(null); }}
                />
              ))}
            </li>
          );
        })}

        {/* Start unten */}
        <li className="flex items-center gap-3 rounded-feld bg-sand px-3 py-2.5 text-sm sm:px-4">
          <Flag className="size-5 shrink-0 text-ink-muted" aria-hidden />
          <span>
            <strong>Start:</strong> Bei jeder Stufe wählt ihr genau eine Belohnung –{" "}
            <span className="whitespace-nowrap">geradeaus</span> oder <MoveUpRight className="inline size-4 align-[-3px]" aria-hidden /> eine Spur schräg weiter.
          </span>
        </li>
      </ol>
    </div>
  );
}

function Feld({
  stufe, spur, s, vorschau, kostenZeigen, kannWaehlen, vorausgewaehlt, onVorauswahl, onAbbrechen, onBestaetigen,
}: {
  stufe: WegStufe;
  spur: Spur;
  s?: StufenStand;
  vorschau: boolean;
  kostenZeigen: boolean;
  kannWaehlen: boolean;
  vorausgewaehlt: boolean;
  onVorauswahl: () => void;
  onAbbrechen: () => void;
  onBestaetigen: () => void;
}) {
  const b = stufe.optionen[spur];
  const f = FARBE[spur];
  const gewaehlt = s?.gewaehlt === spur;
  const waehlbar = !!s?.jetztWaehlbar && s.erlaubt.includes(spur);
  // ausgegraut: Stufe entschieden (andere Spur) oder Spur von der vorherigen Wahl aus nicht erreichbar
  const aus = !vorschau && !gewaehlt && ((s?.gewaehlt && s.gewaehlt !== spur) || (s && s.erlaubt.length > 0 && !s.erlaubt.includes(spur)));
  const gesperrt = !vorschau && !s?.erreicht;

  return (
    <div
      className={cn(
        "relative flex min-h-16 min-w-0 flex-col justify-between overflow-hidden rounded-lg border p-1.5 text-mini leading-snug sm:p-2.5 sm:text-[13px]",
        gewaehlt ? cn(f.flaeche, f.rand, "border-2 font-semibold shadow-sm") : waehlbar ? cn("border-2 border-dashed bg-surface", f.rand) : "border-line bg-surface",
        aus && "opacity-35",
        gesperrt && !aus && "text-ink-muted",
      )}
    >
      <span className="flex gap-1">
        {gewaehlt && <Check className={cn("mt-px size-3.5 shrink-0", f.text)} strokeWidth={3} aria-hidden />}
        <span className="min-w-0 [overflow-wrap:anywhere] [hyphens:auto]" lang="de">{b.titel}</span>
      </span>
      {(kostenZeigen || b.bonusKasse > 0) && (
        <span className="tabular mt-1 text-[10px] text-ink-muted sm:text-xs">
          {b.bonusKasse > 0 && <span className="font-semibold text-money">+{euro(b.bonusKasse)} Kasse</span>}
          {kostenZeigen && <> {b.bonusKasse > 0 && "· "}Kosten {euro(b.kosten)}</>}
        </span>
      )}
      {gewaehlt && <span className="sr-only">gewählt</span>}
      {gesperrt && !aus && <Lock className="absolute right-1 top-1 size-3 opacity-40" aria-label="noch nicht erreicht" />}
      {waehlbar && kannWaehlen && !vorausgewaehlt && (
        <button type="button" onClick={onVorauswahl} className={cn("mt-1.5 rounded-md py-1 text-mini font-bold text-white sm:text-xs", f.punkt)}>
          Wählen<span className="sr-only">: {b.titel}</span>
        </button>
      )}
      {waehlbar && kannWaehlen && vorausgewaehlt && (
        <span className="mt-1.5 flex flex-col gap-1">
          <button type="button" onClick={onBestaetigen} className="rounded-md bg-money py-1 text-mini font-bold text-white sm:text-xs">
            Fest wählen
          </button>
          <button type="button" onClick={onAbbrechen} className="rounded-md py-0.5 text-mini font-semibold text-ink-muted hover:bg-sand sm:text-xs">
            Abbrechen
          </button>
        </span>
      )}
    </div>
  );
}

// Karte fürs Dashboard: Stand, nächste Schwelle, offene Wahl, Spielbrett.
export function KampagnenwegKarte({ stand, onWaehlen }: { stand: WegStand; onWaehlen?: (ab: number, spur: Spur) => void }) {
  const { kampagne, naechsteSchwelle, offeneWahl, bonusKasse, topVerkaeufer, topVerkaeuferEndgueltig } = stand;
  const sortiert = [...kampagne.stufen].sort((a, b) => a.abArtikeln - b.abArtikeln);
  const vorher = [...sortiert].reverse().find((st) => stand.artikel >= st.abArtikeln)?.abArtikeln ?? 0;
  const anteil = naechsteSchwelle ? (stand.artikel - vorher) / Math.max(1, naechsteSchwelle.abArtikeln - vorher) : 1;
  const gewaehltAnzahl = stand.stufen.filter((s) => s.gewaehlt).length;

  return (
    <section aria-labelledby="weg-titel" className="rounded-card border-2 border-gold bg-gold-soft p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h2 id="weg-titel" className="text-xl font-bold">{kampagne.name}</h2>
        <span className="text-xs text-ink-muted">bis {datum(kampagne.ende)}</span>
      </div>
      <p className="mt-1 text-fliess text-ink-muted">{kampagne.beschreibung}</p>

      <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-feld bg-surface p-2.5"><dt className="text-xs text-ink-muted">Artikel bestellt</dt><dd className="tabular font-display text-xl font-bold">{zahl(stand.artikel)}</dd></div>
        <div className="rounded-feld bg-surface p-2.5"><dt className="text-xs text-ink-muted">Belohnungen</dt><dd className="tabular font-display text-xl font-bold">{gewaehltAnzahl}/{sortiert.length}</dd></div>
        <div className="rounded-feld bg-surface p-2.5"><dt className="text-xs text-ink-muted">Extra in die Kasse</dt><dd className="tabular font-display text-xl font-bold text-money">{euro(bonusKasse)}</dd></div>
      </dl>

      <div className="mt-4">
        {naechsteSchwelle ? (
          <>
            <Fortschritt anteil={anteil} groesse="sm" label="Fortschritt zur nächsten Stufe" />
            <p className="mt-2 text-fliess">
              Noch <strong className="tabular">{zahl(naechsteSchwelle.fehlen)} Artikel</strong> bis{" "}
              {naechsteSchwelle.istZiel ? <strong>zum Ziel: {kampagne.ziel.titel}</strong> : <>zur Stufe <strong className="tabular">{naechsteSchwelle.abArtikeln}</strong></>}.
            </p>
          </>
        ) : (
          <p className="text-fliess font-semibold text-money">Ziel erreicht – {kampagne.ziel.titel}! 🎉</p>
        )}
      </div>

      {offeneWahl && onWaehlen && (
        <p role="status" className="mt-4 rounded-feld bg-primary px-4 py-3 text-fliess font-semibold text-white">
          Stufe {offeneWahl.stufe.abArtikeln} erreicht – sucht euch unten eine Belohnung aus!
        </p>
      )}

      <div className="mt-5">
        <KampagnenwegBrett kampagne={kampagne} stand={stand} onWaehlen={onWaehlen} />
      </div>

      {kampagne.topVerkaeufer && (
        <div className="mt-4 flex items-start gap-3 border-t border-gold/60 pt-4">
          <Crown className="mt-0.5 size-5 shrink-0 text-gold-dunkel" aria-hidden />
          <p className="text-fliess">
            <strong>Extra für Platz 1:</strong> {kampagne.topVerkaeufer.beschreibung}.{" "}
            {topVerkaeufer ? (
              <>{topVerkaeuferEndgueltig ? "Gewonnen hat" : "Aktuell vorne:"} <strong>{topVerkaeufer.name}</strong> <span className="tabular text-ink-muted">({zahl(topVerkaeufer.artikel)} Artikel)</span></>
            ) : (
              <span className="text-ink-muted">Noch hat niemand eine Bestellung – wer fängt an?</span>
            )}
          </p>
        </div>
      )}
    </section>
  );
}

// Kurzer Hinweis für die Bestellseite: motiviert Unterstützer:innen, die nächste Stufe zu knacken.
export function KampagnenHinweis({ hinweis }: { hinweis: { fehlen: number; istZiel: boolean; zielTitel: string } | null }) {
  if (!hinweis) return null;
  return (
    <p className="mt-4 flex items-center gap-2 rounded-feld bg-gold-soft px-4 py-3 text-fliess ring-1 ring-gold">
      <Trophy className="size-5 shrink-0 text-gold-dunkel" aria-hidden />
      <span>
        Noch <strong className="tabular">{zahl(hinweis.fehlen)} Artikel</strong>, dann{" "}
        {hinweis.istZiel ? <>gibt es <strong className="text-money">{hinweis.zielTitel}</strong>.</> : <>schaltet die Gruppe die nächste Belohnung frei.</>}
      </span>
    </p>
  );
}
