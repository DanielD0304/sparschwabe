import { ArrowRight, Check, Quote } from "lucide-react";
import Link from "next/link";
import { getProdukt, imKatalog } from "@/data/produkte";
import type { Produkt } from "@/data/types";
import { rechne } from "@/lib/berechnungen";
import { MARKT_ANTEIL, PROTOTYP } from "@/lib/brand";
import { euro, zahl } from "@/lib/utils";
import { EmpfehlenTeaser } from "./EmpfehlenTeaser";
import { GewinnRechner } from "./GewinnRechner";
import { ProduktKarte } from "./ProduktKarte";
import { Button } from "./ui/button";
import { Abschnitt, Card, Container, Eyebrow } from "./ui/misc";

export type ZielgruppenInhalt = {
  eyebrow: string;
  titel: string;
  intro: string;
  beispiele: { titel: string; gruppe: number; verkaeufe: number; produktIds: string[]; wofuer: string }[];
  vorteile: string[];
  produktIds: string[];
  zitat: { text: string; wer: string };
  rechnerStart: number;
  empfehlenText: string; // Hinweis aufs Empfehlungsprogramm am Seitenende
};

// Gleiche Struktur für Vereine und Schulklassen, andere Beispiele und Zahlen.
export function ZielgruppenSeite({ inhalt }: { inhalt: ZielgruppenInhalt }) {
  const produkte = inhalt.produktIds.map((id) => getProdukt(id)).filter((p): p is Produkt => !!p && imKatalog(p));
  return (
    <>
      <section className="border-b border-line bg-sand/60">
        <Container className="py-12 sm:py-16">
          <Eyebrow>{inhalt.eyebrow}</Eyebrow>
          <h1 className="mt-2 max-w-3xl text-4xl font-extrabold sm:text-6xl">{inhalt.titel}</h1>
          <p className="mt-4 max-w-2xl text-lg text-ink-muted sm:text-xl">{inhalt.intro}</p>
          <Button asChild size="lg" className="mt-7"><Link href="/aktion-starten">Aktion starten <ArrowRight /></Link></Button>
        </Container>
      </section>

      <Abschnitt eyebrow="Beispielrechnungen" titel="Was realistisch drin ist">
        <div className="grid gap-4 md:grid-cols-3">
          {inhalt.beispiele.map((b) => {
            const r = rechne({ gruppengroesse: b.gruppe, verkaeufeProPerson: b.verkaeufe, produktIds: b.produktIds });
            return (
              <Card key={b.titel} className="flex flex-col">
                <h3 className="text-lg font-bold">{b.titel}</h3>
                <p className="text-fliess text-ink-muted">{b.wofuer}</p>
                <p className="tabular mt-4 font-display text-4xl font-extrabold text-money">{euro(r.erloes)}</p>
                <p className="tabular mt-1 text-sm text-ink-muted">
                  {b.gruppe} × {b.verkaeufe} Verkäufe = {zahl(r.artikelGesamt)} Artikel × Ø {euro(r.durchschnittAnteil)}
                </p>
                {r.mehrAlsMarkt > 0 && (
                  <p className="tabular mt-3 border-t border-line pt-3 text-sm">
                    Bei {euro(MARKT_ANTEIL)}/Artikel: {euro(r.erloesMarkt)} · <strong className="text-money">+{euro(r.mehrAlsMarkt)}</strong>
                  </p>
                )}
              </Card>
            );
          })}
        </div>
      </Abschnitt>

      <Abschnitt eyebrow="Warum bei uns" titel="Gemacht für Leute mit wenig Zeit" className="bg-surface">
        <div className={PROTOTYP ? "grid gap-8 lg:grid-cols-[1.2fr_1fr]" : undefined}>
          <ul className="space-y-4">
            {inhalt.vorteile.map((v) => (
              <li key={v} className="flex gap-3 text-lesen">
                <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-money-soft"><Check className="size-4 text-money" aria-hidden /></span>
                {v}
              </li>
            ))}
          </ul>
          {/* Erfundene Zitate nur im Prototyp – im Betrieb erst mit echten, freigegebenen Stimmen */}
          {PROTOTYP && (
            <figure className="rounded-card bg-primary-soft p-6">
              <Quote className="size-8 text-primary" aria-hidden />
              <blockquote className="mt-2 text-lg font-medium">{inhalt.zitat.text}</blockquote>
              <figcaption className="mt-3 text-sm text-ink-muted">{inhalt.zitat.wer} <span className="italic">(fiktives Beispiel)</span></figcaption>
            </figure>
          )}
        </div>
      </Abschnitt>

      <Abschnitt eyebrow="Beliebt bei euch" titel="Diese Produkte laufen gut">
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {produkte.map((p) => <ProduktKarte key={p.id} produkt={p} />)}
        </div>
      </Abschnitt>

      <Abschnitt eyebrow="Selbst rechnen" titel="Und bei euch?" className="bg-surface">
        <GewinnRechner kompakt startGruppe={inhalt.rechnerStart} />
      </Abschnitt>

      <EmpfehlenTeaser text={inhalt.empfehlenText} />
    </>
  );
}
