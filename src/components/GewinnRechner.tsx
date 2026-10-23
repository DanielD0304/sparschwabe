"use client";

import { ArrowRight, Cake } from "lucide-react";
import Link from "next/link";
import { useId, useState } from "react";
import { KATALOG } from "@/data/produkte";
import { rechne } from "@/lib/berechnungen";
import { KUCHENBASAR_ERLOES, MARKT_ANTEIL } from "@/lib/brand";
import { cn, euro, zahl } from "@/lib/utils";
import { Betrag } from "./Betrag";
import { Button } from "./ui/button";
import { Checkbox, Slider } from "./ui/slider";

// Alle Produkte sind in jeder Aktion bestellbar; abwählen = "verkauft sich bei uns eher nicht".
const STANDARD_AUSWAHL = KATALOG.map((p) => p.id);

// Zahlen im Rechenweg: auf 4 Nachkommastellen gekürzt anzeigen, aber nichts „glätten“.
const genau = (n: number) =>
  new Intl.NumberFormat("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 4 }).format(n);

export function GewinnRechner({
  kompakt = false,
  startGruppe = 25,
}: {
  kompakt?: boolean;
  startGruppe?: number;
}) {
  const [gruppe, setGruppe] = useState(startGruppe);
  const [verkaeufe, setVerkaeufe] = useState(8);
  const [auswahl, setAuswahl] = useState<string[]>(STANDARD_AUSWAHL);
  const uid = useId();
  const r = rechne({ gruppengroesse: gruppe, verkaeufeProPerson: verkaeufe, produktIds: auswahl });

  const toggle = (id: string) =>
    setAuswahl((a) => (a.includes(id) ? a.filter((x) => x !== id) : [...a, id]));

  return (
    <div className={cn("grid gap-6 lg:grid-cols-[1fr_1.05fr] lg:gap-10", kompakt && "lg:grid-cols-2")}>
      {/* Eingaben */}
      <div className="space-y-7">
        <div>
          <div className="flex items-baseline justify-between">
            <span id={`${uid}-g`} className="font-semibold">Wie viele seid ihr?</span>
            <span className="tabular font-display text-2xl font-bold">{gruppe}</span>
          </div>
          <Slider
            label="Gruppengröße"
            className="mt-2"
            min={5}
            max={120}
            step={1}
            value={[gruppe]}
            onValueChange={([v]) => setGruppe(v)}
          />
          <div className="mt-1 flex justify-between text-xs text-ink-muted"><span>5</span><span>120</span></div>
        </div>
        <div>
          <div className="flex items-baseline justify-between">
            <span id={`${uid}-v`} className="font-semibold">Verkäufe pro Person</span>
            <span className="tabular font-display text-2xl font-bold">{verkaeufe}</span>
          </div>
          <Slider
            label="Verkäufe pro Person"
            className="mt-2"
            min={1}
            max={20}
            step={1}
            value={[verkaeufe]}
            onValueChange={([v]) => setVerkaeufe(v)}
          />
          <div className="mt-1 flex justify-between text-xs text-ink-muted"><span>1</span><span>20</span></div>
          <p className="mt-2 text-sm text-ink-muted">8 ist realistisch: Eltern, Großeltern, Nachbarn, Patentante.</p>
        </div>

        {!kompakt && (
          <fieldset>
            <legend className="font-semibold">Womit rechnet ihr?</legend>
            <p className="mt-1 text-sm text-ink-muted">Alle Produkte sind in jeder Aktion bestellbar. Wählt ab, was bei euch vermutlich kaum gekauft wird.</p>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {KATALOG.map((p) => {
                const aktiv = auswahl.includes(p.id);
                const fid = `${uid}-${p.id}`;
                return (
                  <label
                    key={p.id}
                    htmlFor={fid}
                    className={cn(
                      "flex cursor-pointer items-center gap-3 rounded-feld border px-3 py-2.5 transition-colors",
                      aktiv ? "border-primary bg-primary-soft/60" : "border-line bg-surface hover:bg-sand/60",
                    )}
                  >
                    <Checkbox id={fid} checked={aktiv} onCheckedChange={() => toggle(p.id)} />
                    <span className="flex-1 text-fliess leading-tight">{p.name}</span>
                    <span className="tabular text-sm font-semibold text-money">{euro(p.gruppenanteil)}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>
        )}
      </div>

      {/* Ergebnis */}
      <div className="flex flex-col gap-4">
        <div className="rounded-card bg-ink p-6 text-white sm:p-8" aria-live="polite">
          <p className="text-sm font-semibold uppercase tracking-wider text-white/70">Das bleibt bei euch</p>
          {auswahl.length === 0 ? (
            <p className="mt-3 text-lg">Wählt mindestens ein Produkt aus, dann rechnen wir.</p>
          ) : (
            <>
              <Betrag wert={r.erloes} className="mt-1 block font-display text-5xl font-extrabold text-money-auf-dunkel sm:text-6xl" />
              {/* Vergleich nur, wenn die Auswahl mehr bringt als der Marktanteil – sonst wäre „nur“ falsch */}
              {r.mehrAlsMarkt > 0 && (
                <p className="mt-4 text-fliess leading-relaxed text-white/85">
                  Mit {euro(MARKT_ANTEIL)} pro Artikel wären es nur{" "}
                  <span className="tabular font-semibold text-white">{euro(r.erloesMarkt)}</span> — ihr bekommt{" "}
                  <span className="tabular font-bold text-money-auf-dunkel">{euro(r.mehrAlsMarkt)} mehr</span>.
                </p>
              )}
            </>
          )}
        </div>

        {auswahl.length > 0 && (
          <div className="flex items-center gap-4 rounded-card border border-line bg-warning-soft p-5">
            <Cake className="size-9 shrink-0 text-primary" aria-hidden />
            <p className="text-fliess">
              Dafür müsstet ihr etwa{" "}
              <strong className="tabular text-lg">{zahl(Math.round(r.kuchenbasare * 10) / 10)} Kuchenbasare</strong>{" "}
              veranstalten (1 Basar ≈ {euro(KUCHENBASAR_ERLOES)}).
            </p>
          </div>
        )}

        {auswahl.length > 0 && (
          <details className="group rounded-card border border-line bg-surface p-5" open={!kompakt}>
            <summary className="cursor-pointer font-semibold marker:text-primary">So rechnen wir</summary>
            <ol className="mt-4 space-y-3 text-fliess">
              <li>
                <span className="text-ink-muted">Verkaufte Artikel:</span>{" "}
                <span className="tabular">{gruppe} Personen × {verkaeufe} Verkäufe = <strong>{zahl(r.artikelGesamt)} Artikel</strong></span>
              </li>
              <li>
                <span className="text-ink-muted">Ø Anteil pro Artikel:</span>{" "}
                <span className="tabular">
                  ({r.anteile.map((a) => genau(a.anteil)).join(" + ")}) ÷ {r.anteile.length} ={" "}
                  <strong>{genau(r.durchschnittAnteil)} €</strong>
                </span>
                <span className="mt-0.5 block text-sm text-ink-muted">
                  Annahme: Jedes gewählte Produkt verkauft sich gleich oft.
                </span>
              </li>
              <li>
                <span className="text-ink-muted">Euer Erlös:</span>{" "}
                <span className="tabular">{zahl(r.artikelGesamt)} × {genau(r.durchschnittAnteil)} € = <strong>{genau(r.erloes)} €</strong></span>
              </li>
              <li>
                <span className="text-ink-muted">Zum Vergleich:</span>{" "}
                <span className="tabular">{zahl(r.artikelGesamt)} × {genau(MARKT_ANTEIL)} € = {genau(r.erloesMarkt)} €</span>
              </li>
              <li>
                <span className="text-ink-muted">Kuchenbasare:</span>{" "}
                <span className="tabular">{genau(r.erloes)} € ÷ {KUCHENBASAR_ERLOES} € = {genau(r.kuchenbasare)}</span>
              </li>
            </ol>
          </details>
        )}

        {kompakt ? (
          <Button asChild variant="secondary" className="self-start">
            <Link href="/rechner">
              Mit eigener Produktauswahl rechnen <ArrowRight />
            </Link>
          </Button>
        ) : (
          <Button asChild size="lg" className="self-start">
            <Link href="/aktion-starten">
              Mit diesen Zahlen Aktion starten <ArrowRight />
            </Link>
          </Button>
        )}
      </div>
    </div>
  );
}
