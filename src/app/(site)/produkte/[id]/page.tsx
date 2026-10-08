import { ArrowLeft, ArrowRight, MapPin, Sparkles } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ProduktBild } from "@/components/ProduktBild";
import { ProduktKarte } from "@/components/ProduktKarte";
import { Button } from "@/components/ui/button";
import { Badge, Card, Container } from "@/components/ui/misc";
import { getProdukt, PRODUKTE } from "@/data/produkte";
import { MARKT_ANTEIL, VEREINSEDITION_MIN_MENGE } from "@/lib/brand";
import { euro } from "@/lib/utils";
import { JsonLd } from "@/components/JsonLd";
import { seite, SITE_URL } from "@/lib/seo";
import { BRAND } from "@/lib/brand";

type Props = { params: Promise<{ id: string }> };

export function generateStaticParams() {
  return PRODUKTE.map((p) => ({ id: p.id }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = getProdukt((await params).id);
  if (!p) return { title: "Produkt nicht gefunden", robots: { index: false } };
  return seite(
    `${p.name} – ${euro(p.gruppenanteil)} für eure Gruppe`,
    `${p.kurzbeschreibung} ${euro(p.vk)} Verkaufspreis, davon ${euro(p.gruppenanteil)} für euren Verein oder eure Klasse. ${p.herkunft}.`,
    `/produkte/${p.id}`,
  );
}

export default async function ProduktDetail({ params }: Props) {
  const produkt = getProdukt((await params).id);
  if (!produkt) notFound();

  const plattform = produkt.vk - produkt.gruppenanteil;
  const anteilProzent = Math.round((produkt.gruppenanteil / produkt.vk) * 100);
  const aehnlich = PRODUKTE.filter((p) => p.id !== produkt.id && p.kategorie === produkt.kategorie).slice(0, 3);
  const weitere = aehnlich.length ? aehnlich : PRODUKTE.filter((p) => p.id !== produkt.id).slice(0, 3);

  return (
    <Container className="py-8 sm:py-12">
      <JsonLd
        daten={{
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "Product",
              name: produkt.name,
              description: produkt.beschreibung,
              category: produkt.kategorie,
              brand: { "@type": "Brand", name: BRAND },
              image: `${SITE_URL}/opengraph-image`,
              offers: { "@type": "Offer", price: produkt.vk.toFixed(2), priceCurrency: "EUR", url: `${SITE_URL}/produkte/${produkt.id}` },
            },
            {
              "@type": "BreadcrumbList",
              itemListElement: [
                { "@type": "ListItem", position: 1, name: "Start", item: SITE_URL },
                { "@type": "ListItem", position: 2, name: "Produkte", item: `${SITE_URL}/produkte` },
                { "@type": "ListItem", position: 3, name: produkt.name, item: `${SITE_URL}/produkte/${produkt.id}` },
              ],
            },
          ],
        }}
      />
      <Link href="/produkte" className="inline-flex items-center gap-1 text-[15px] font-semibold text-primary hover:underline">
        <ArrowLeft className="size-4" aria-hidden /> Alle Produkte
      </Link>

      <div className="mt-6 grid gap-8 lg:grid-cols-2 lg:gap-14">
        <div className="overflow-hidden rounded-[var(--radius-card)] border border-line">
          <ProduktBild produkt={produkt} />
        </div>

        <div>
          <div className="flex flex-wrap gap-2">
            <Badge>{produkt.kategorie}</Badge>
            {produkt.vereinsedition && (
              <Badge ton="primary"><Sparkles className="size-3.5" aria-hidden /> Vereinsedition möglich</Badge>
            )}
          </div>
          <h1 className="mt-3 text-4xl font-bold sm:text-5xl">{produkt.name}</h1>
          <p className="mt-3 text-lg text-ink-muted">{produkt.kurzbeschreibung}</p>
          <p className="mt-4 flex items-center gap-2 text-[15px] font-medium">
            <MapPin className="size-4 text-primary" aria-hidden /> {produkt.herkunft}
          </p>

          {/* Marge offenlegen */}
          <Card className="mt-6 bg-sand/50">
            <h2 className="font-sans text-sm font-bold uppercase tracking-wider text-ink-muted">Wohin das Geld geht</h2>
            <div className="mt-4 grid grid-cols-2 gap-4">
              <div>
                <div className="text-sm text-ink-muted">Verkaufspreis</div>
                <div className="tabular font-display text-3xl font-bold">{euro(produkt.vk)}</div>
              </div>
              <div>
                <div className="text-sm text-ink-muted">Bleibt bei eurer Gruppe</div>
                <div className="tabular font-display text-3xl font-bold text-money">{euro(produkt.gruppenanteil)}</div>
              </div>
            </div>
            <div className="mt-4 flex h-4 overflow-hidden rounded-full" aria-hidden>
              <div className="bg-money" style={{ width: `${anteilProzent}%` }} />
              <div className="flex-1 bg-sand-dark" />
            </div>
            <p className="mt-3 text-sm text-ink-muted">
              {anteilProzent} % des Preises bleiben bei euch. Die übrigen {euro(plattform)} decken Ware, Verpackung, Versand
              und unseren Betrieb. Bei anderen Anbietern sind es meist {euro(MARKT_ANTEIL)} pro Artikel.
            </p>
          </Card>

          <div className="mt-6 space-y-3 text-[17px] leading-relaxed">
            <p>{produkt.beschreibung}</p>
          </div>

          {produkt.vereinsedition ? (
            <div className="mt-6 rounded-2xl border border-primary/30 bg-primary-soft p-5">
              <p className="flex items-center gap-2 font-bold text-primary-hover">
                <Sparkles className="size-5" aria-hidden /> Vereinsedition
              </p>
              <p className="mt-1 text-[15px]">
                Ab {VEREINSEDITION_MIN_MENGE} Stück mit eurem Vereinslogo oder Jahrgangsmotiv. Gleicher Preis, gleicher
                Anteil – Vorlaufzeit etwa drei Wochen.
              </p>
            </div>
          ) : (
            <p className="mt-6 text-sm text-ink-muted">Dieses Produkt gibt es nur in der Standardausführung.</p>
          )}

          <Button asChild size="lg" className="mt-8 w-full sm:w-auto">
            <Link href="/aktion-starten">
              Aktion starten – alle Produkte inklusive <ArrowRight />
            </Link>
          </Button>
        </div>
      </div>

      <section className="mt-16">
        <h2 className="text-2xl font-bold">Passt gut dazu</h2>
        <div className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {weitere.map((p) => (
            <ProduktKarte key={p.id} produkt={p} />
          ))}
        </div>
      </section>
    </Container>
  );
}
