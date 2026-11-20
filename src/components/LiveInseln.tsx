"use client";

// Client-Inseln für Seiten, die sonst serverseitig gerendert werden (gut für Suchmaschinen).
import { ArrowRight, Crown, Gift } from "lucide-react";
import Link from "next/link";
import type { StartseitenDaten } from "@/data/api";
import { useApi } from "@/lib/useApi";
import { datum } from "@/lib/utils";
import { AktionKarte } from "./AktionKarte";
import { KampagnenwegBrett } from "./Kampagnenweg";
import { Button } from "./ui/button";
import { Abschnitt } from "./ui/misc";

function useStartseite() {
  return useApi<StartseitenDaten>("/api/oeffentlich");
}

// Beispielaktionen gibt es nur im Demo-Modus (DEMO_DATEN=true). Im Betrieb liefert die API keine – dann erscheint der Abschnitt gar nicht.
export function BeispielAktionen() {
  const { daten } = useStartseite();
  if (!daten?.beispiele.length) return null;
  return (
    <Abschnitt eyebrow="Live-Beispiele" titel="So sieht eine laufende Aktion aus" className="bg-surface" intro="Zwei Demo-Aktionen – klickt euch durch Dashboard und persönlichen Bestell-Link.">
      <div className="grid gap-5 md:grid-cols-2">
        {daten.beispiele.map((b) => <AktionKarte key={b.aktion.code} {...b} />)}
      </div>
    </Abschnitt>
  );
}

export function BeispielSammelLink() {
  const { daten } = useStartseite();
  const link = daten?.beispiele[0]?.bestellLink;
  if (!link) return null;
  return (
    <Button asChild size="lg" className="mt-8 bg-white text-ink hover:bg-sand">
      <Link href={link}>Beispiel-Bestell-Link ansehen <ArrowRight /></Link>
    </Button>
  );
}

// Zeigt den aktuell laufenden Kampagnenweg. Läuft keiner (so lange es keine Partner für die Belohnungen gibt),
// steht stattdessen ein ehrlicher Hinweis „geplant“ – ohne Versprechen und ohne Termin.
export function KampagnenTeaser() {
  const { daten, laedt } = useStartseite();
  const k = daten?.kampagne;
  if (!k) {
    if (laedt && !daten) return null;
    return (
      <section aria-labelledby="kampagne-titel" className="py-14 sm:py-20">
        <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
          <div className="rounded-card border-2 border-dashed border-gold bg-gold-soft p-6 sm:p-10">
            <p className="flex items-center gap-2 text-sm font-bold uppercase tracking-[0.12em] text-primary">
              <Gift className="size-4" aria-hidden /> Geplant
            </p>
            <h2 id="kampagne-titel" className="mt-2 text-3xl font-bold sm:text-4xl">Der Kampagnenweg kommt noch</h2>
            <p className="mt-3 max-w-2xl text-lg text-ink-muted">
              Wir arbeiten an Belohnungen für besonders erfolgreiche Gruppen – mit Partnern aus der Region. Sobald sie stehen, zeigen wir sie hier. Euer Anteil pro Artikel gilt schon jetzt.
            </p>
            <p className="mt-3 text-sm text-ink-muted">
              Du führst ein Unternehmen und möchtest Belohnungen beisteuern?{" "}
              <Link href="/partner" className="font-semibold text-primary hover:underline">Hier melden</Link>
            </p>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section aria-labelledby="kampagne-titel" className="py-14 sm:py-20">
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
        <div className="grid items-center gap-8 rounded-card border-2 border-gold bg-gold-soft p-6 sm:p-10 lg:grid-cols-[1fr_1.3fr]">
          <div>
            <p className="flex items-center gap-2 text-sm font-bold uppercase tracking-[0.12em] text-primary">
              <Gift className="size-4" aria-hidden /> Aktuelle Kampagne · bis {datum(k.ende)}
            </p>
            <h2 id="kampagne-titel" className="mt-2 text-3xl font-bold sm:text-4xl">Euer Kampagnenweg: Belohnungen auf jeder Stufe</h2>
            <p className="mt-3 text-lg text-ink-muted">{k.beschreibung}</p>
            {k.topVerkaeufer && (
              <p className="mt-4 flex items-start gap-2 text-fliess">
                <Crown className="mt-0.5 size-5 shrink-0 text-gold-dunkel" aria-hidden />
                <span><strong>Für Platz 1 jeder Aktion:</strong> {k.topVerkaeufer.beschreibung}.</span>
              </p>
            )}
            <p className="mt-3 text-sm text-ink-muted">Drei Spuren: mehr Geld in die Kasse, Service rund um eure Aktion oder Erlebnisse fürs Komitee. Gilt für alle Aktionen, die im Kampagnenzeitraum starten – zusätzlich zu euren 5 € pro Artikel.</p>
          </div>
          <KampagnenwegBrett kampagne={k} kompakt />
        </div>
      </div>
    </section>
  );
}
