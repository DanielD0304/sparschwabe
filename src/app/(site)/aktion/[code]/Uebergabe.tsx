"use client";

import { HandCoins, Info, Printer } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/misc";
import { Leerzustand } from "@/components/ui/zustaende";
import type { DashboardDaten } from "@/data/api";
import type { Aktion } from "@/data/types";
import { uebergabeErledigt, type UebergabeBestellung, type UebergabeFeld } from "@/lib/berechnungen";
import { apiSenden } from "@/lib/useApi";
import { cn, datumZeit, euro, zahl } from "@/lib/utils";

// Link zur Druckansicht (eigene Seite ohne Website-Rahmen). „ohne“ = Sammel-Link-Bestellungen ohne Zuordnung.
export const druckLink = (code: string, token: string | null, teilnehmerId?: string | null) => {
  const q = new URLSearchParams();
  if (token) q.set("k", token);
  if (teilnehmerId !== undefined) q.set("t", teilnehmerId ?? "ohne");
  const s = q.toString();
  return `/uebergabe/${code}${s ? `?${s}` : ""}`;
};

// Übergabeliste im Dashboard (Paket 13): ab Lieferung. Je Bestellung „übergeben“ und „kassiert“ abhaken, gruppiert nach
// Teilnehmer (wer was verteilt). Die Haken speichert der Server; setzen geht nur über den Verwaltungslink.
export function Uebergabe({
  aktion,
  liste,
  abhaken,
  token,
  onGeaendert,
}: {
  aktion: Aktion;
  liste: NonNullable<DashboardDaten["uebergabe"]>;
  abhaken: boolean;
  token: string | null;
  onGeaendert: () => Promise<void>;
}) {
  const [nurOffen, setNurOffen] = useState(false);
  // Gerade gesendete Haken: zeigen schon den neuen Stand, bis die Antwort da ist
  const [laufend, setLaufend] = useState<Record<string, boolean>>({});
  const [fehler, setFehler] = useState<string | null>(null);
  const s = liste.summen;

  const setzen = async (b: UebergabeBestellung, feld: UebergabeFeld, erledigt: boolean) => {
    const schluessel = `${b.id}:${feld}`;
    setFehler(null);
    setLaufend((l) => ({ ...l, [schluessel]: erledigt }));
    try {
      await apiSenden(`/api/aktionen/${aktion.code}/uebergabe`, "POST", { k: token, bestellungId: b.id, feld, erledigt });
      await onGeaendert();
    } catch (e) {
      setFehler(e instanceof Error ? e.message : "Das hat nicht geklappt.");
    } finally {
      setLaufend(({ [schluessel]: _, ...rest }) => rest);
    }
  };
  const wert = (b: UebergabeBestellung, feld: UebergabeFeld) =>
    laufend[`${b.id}:${feld}`] ?? !!(feld === "uebergeben" ? b.uebergebenAm : b.kassiertAm);

  const bloecke = liste.bloecke
    .map((block) => ({ ...block, sichtbar: nurOffen ? block.bestellungen.filter((b) => !uebergabeErledigt(b)) : block.bestellungen }))
    .filter((block) => block.sichtbar.length > 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-bold"><HandCoins className="size-5" aria-hidden /> Übergabe</h2>
          <p className="mt-1 max-w-2xl text-[15px] text-ink-muted">
            Wer bringt welche Bestellung vorbei, und ist das Geld schon da? Hak hier ab, was übergeben und kassiert ist – so braucht ihr
            keine eigene Liste.
          </p>
        </div>
        <Button asChild variant="secondary">
          <a href={druckLink(aktion.code, token)} target="_blank" rel="noopener"><Printer /> Alle drucken</a>
        </Button>
      </div>

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Summe label="Zu kassieren gesamt" wert={euro(s.zuKassieren)} />
        <Summe label="Bereits kassiert" wert={euro(s.kassiert)} ton="money" />
        <Summe label="Noch offen" wert={euro(s.offen)} ton={s.offen > 0 ? "primary" : "money"} />
        <Summe label="Offene Übergaben" wert={`${zahl(s.offeneUebergaben)} von ${zahl(s.anzahl)}`} />
      </dl>

      <p className="flex items-start gap-2 rounded-xl bg-sand/70 p-3 text-[15px]">
        <Info className="mt-0.5 size-4 shrink-0 text-ink-muted" aria-hidden />
        <span>
          Der Betrag an uns richtet sich nach der <strong>Rechnung</strong> (Abschnitt „Abrechnung“), nicht danach, wie viel ihr schon kassiert
          habt. Die Haken hier sind nur für euren Überblick.
        </span>
      </p>

      {!abhaken && (
        <p className="rounded-xl bg-warning-soft p-3 text-sm">
          {token ? "Die Aktion ist anonymisiert – die Liste lässt sich nicht mehr ändern." : "Nur lesen: Haken setzen geht nur über den Verwaltungslink der Kontaktperson."}
        </p>
      )}
      {fehler && <p role="alert" className="rounded-xl bg-danger-soft p-3 text-sm font-medium text-danger">{fehler}</p>}

      <fieldset className="flex flex-wrap gap-1 rounded-full border border-line bg-surface p-1 text-sm font-semibold sm:w-fit">
        <legend className="sr-only">Anzeigen</legend>
        {[
          { offen: false, label: "Alle" },
          { offen: true, label: "Nur offene" },
        ].map((f) => (
          <label key={f.label} className={cn("cursor-pointer rounded-full px-4 py-1.5", nurOffen === f.offen ? "bg-ink text-white" : "text-ink-muted hover:text-ink")}>
            <input type="radio" name="uebergabe-filter" className="sr-only" checked={nurOffen === f.offen} onChange={() => setNurOffen(f.offen)} />
            {f.label}
          </label>
        ))}
      </fieldset>

      {liste.bloecke.length === 0 ? (
        <Leerzustand titel="Keine Bestellungen" text="Diese Aktion hat keine bestätigten Bestellungen." />
      ) : bloecke.length === 0 ? (
        <Leerzustand titel="Alles erledigt" text="Alle Bestellungen sind übergeben und kassiert. Stark!" />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {bloecke.map((block) => (
            <Card key={block.teilnehmerId ?? "ohne"} className="p-4 sm:p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <h3 className="text-lg font-bold">{block.name}</h3>
                <a
                  href={druckLink(aktion.code, token, block.teilnehmerId)}
                  target="_blank"
                  rel="noopener"
                  className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline"
                >
                  <Printer className="size-4" aria-hidden /> Drucken
                </a>
              </div>
              <p className="tabular text-sm text-ink-muted">
                {block.teilnehmerId === null && "Übergibt die Kontaktperson · "}
                {euro(block.offen)} offen · {zahl(block.offeneUebergaben)} von {zahl(block.anzahl)} noch zu übergeben
              </p>
              <ul className="mt-3 divide-y divide-line border-t border-line">
                {block.sichtbar.map((b) => (
                  <li key={b.id} className="py-3">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="min-w-0 font-semibold break-words">{b.besteller}</span>
                      <span className="tabular shrink-0 font-bold">{euro(b.betrag)}</span>
                    </div>
                    <p className="text-sm text-ink-muted">{b.positionen.map((p) => `${p.menge}× ${p.name}`).join(", ")}</p>
                    <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2">
                      {(["uebergeben", "kassiert"] as const).map((feld) => {
                        const an = wert(b, feld);
                        const zeit = feld === "uebergeben" ? b.uebergebenAm : b.kassiertAm;
                        return (
                          <label key={feld} className={cn("flex min-h-9 items-center gap-2 text-[15px]", abhaken ? "cursor-pointer" : "cursor-default")}>
                            <input
                              type="checkbox"
                              className="size-5 accent-[var(--color-money)]"
                              checked={an}
                              disabled={!abhaken || `${b.id}:${feld}` in laufend}
                              onChange={(e) => setzen(b, feld, e.target.checked)}
                            />
                            <span className={cn(an && "font-semibold text-money")}>{feld === "uebergeben" ? "übergeben" : "kassiert"}</span>
                            {an && zeit && <span className="tabular text-xs text-ink-muted">{datumZeit(zeit)}</span>}
                          </label>
                        );
                      })}
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

function Summe({ label, wert, ton }: { label: string; wert: string; ton?: "money" | "primary" }) {
  return (
    <div className="rounded-xl border border-line bg-surface p-4">
      <dt className="text-sm text-ink-muted">{label}</dt>
      <dd className={cn("tabular mt-1 font-display text-2xl font-bold", ton === "money" && "text-money", ton === "primary" && "text-primary")}>{wert}</dd>
    </div>
  );
}
