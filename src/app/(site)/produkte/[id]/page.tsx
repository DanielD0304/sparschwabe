import { ArrowLeft, ArrowRight, MapPin, Sparkles } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ProduktGalerie } from "@/components/ProduktGalerie";
import { ProduktKarte } from "@/components/ProduktKarte";
import { Button } from "@/components/ui/button";
import { Badge, Card, Container } from "@/components/ui/misc";
import { getProdukt, imKatalog, KATALOG_ANZEIGE, PRODUKTE, VARIANTENGRUPPEN, varianten } from "@/data/produkte";
import type { Produkt } from "@/data/types";
import { grundpreisText } from "@/lib/berechnungen";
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
  if (!imKatalog(p)) return { title: p.name, robots: { index: false } };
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
  const grundpreis = grundpreisText(produkt);
  // Andere Produkte; Sorten derselben Gruppe stehen schon in der Sorten-Auswahl
  const anderes = (p: Produkt) => p.id !== produkt.id && (!produkt.variantengruppe || p.variantengruppe !== produkt.variantengruppe);
  const aehnlich = KATALOG_ANZEIGE.filter((p) => anderes(p) && p.kategorie === produkt.kategorie).slice(0, 3);
  const weitere = aehnlich.length ? aehnlich : KATALOG_ANZEIGE.filter(anderes).slice(0, 3);
  const sorten = imKatalog(produkt) ? varianten(produkt) : [];
  const gruppe = produkt.variantengruppe ? VARIANTENGRUPPEN[produkt.variantengruppe] : undefined;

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
              image: produkt.bilder?.length ? produkt.bilder.map((b) => `${SITE_URL}${b}`) : `${SITE_URL}/opengraph-image`,
              ...(imKatalog(produkt) && {
                offers: { "@type": "Offer", price: produkt.vk.toFixed(2), priceCurrency: "EUR", url: `${SITE_URL}/produkte/${produkt.id}` },
              }),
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
      <Link href="/produkte" className="inline-flex items-center gap-1 text-fliess font-semibold text-primary hover:underline">
        <ArrowLeft className="size-4" aria-hidden /> Alle Produkte
      </Link>

      <div className="mt-6 grid gap-8 lg:grid-cols-2 lg:gap-14">
        <ProduktGalerie produkt={produkt} />

        <div>
          <div className="flex flex-wrap gap-2">
            <Badge>{produkt.kategorie}</Badge>
            {produkt.vereinsedition && (
              <Badge ton="primary"><Sparkles className="size-3.5" aria-hidden /> Vereinsedition möglich</Badge>
            )}
          </div>
          <h1 className="mt-3 text-4xl font-bold sm:text-5xl">{produkt.name}</h1>
          {!imKatalog(produkt) && (
            <p className="mt-3 rounded-feld border border-line bg-sand/60 px-4 py-3 text-fliess font-semibold">
              Dieses Produkt gibt es nicht mehr im Sortiment. Bestehende Bestellungen werden wie bestellt geliefert.
            </p>
          )}
          <p className="mt-3 text-lg text-ink-muted">{produkt.kurzbeschreibung}</p>
          {gruppe && sorten.length > 1 && (
            <nav aria-label={`${gruppe.auswahl} wählen`} className="mt-5">
              <p className="text-sm font-semibold">{gruppe.auswahl}: {produkt.variante}</p>
              <ul className="mt-2 flex flex-wrap gap-2">
                {sorten.map((v) => (
                  <li key={v.id}>
                    <Link
                      href={`/produkte/${v.id}`}
                      aria-current={v.id === produkt.id ? "page" : undefined}
                      className={
                        v.id === produkt.id
                          ? "inline-block rounded-full border border-primary bg-primary-soft px-3 py-1.5 text-sm font-semibold"
                          : "inline-block rounded-full border border-line bg-surface px-3 py-1.5 text-sm hover:border-primary"
                      }
                    >
                      {v.variante} <span className="tabular text-ink-muted">{euro(v.vk)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          )}
          <p className="mt-4 flex items-center gap-2 text-fliess font-medium">
            <MapPin className="size-4 text-primary" aria-hidden /> {produkt.herkunft}
          </p>

          {/* Marge offenlegen */}
          <Card className="mt-6 bg-sand/50">
            <h2 className="font-sans text-sm font-bold uppercase tracking-wider text-ink-muted">Wohin das Geld geht</h2>
            <div className="mt-4 grid grid-cols-2 gap-4">
              <div>
                <div className="text-sm text-ink-muted">Verkaufspreis</div>
                <div className="tabular font-display text-3xl font-bold">{euro(produkt.vk)}</div>
                <div className="tabular text-sm text-ink-muted">inkl. {produkt.mwstSatz} % MwSt.{grundpreis && ` · ${grundpreis}`}</div>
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
              und unseren Betrieb.{produkt.gruppenanteil > MARKT_ANTEIL && <> Bei anderen Anbietern sind es meist {euro(MARKT_ANTEIL)} pro Artikel.</>}
            </p>
          </Card>

          <div className="mt-6 space-y-3 text-lesen">
            <p>{produkt.beschreibung}</p>
          </div>

          <ProduktDetails produkt={produkt} grundpreis={grundpreis} />

          {produkt.vereinsedition ? (
            <div className="mt-6 rounded-card border border-primary/30 bg-primary-soft p-5">
              <p className="flex items-center gap-2 font-bold text-primary-hover">
                <Sparkles className="size-5" aria-hidden /> Vereinsedition
              </p>
              <p className="mt-1 text-fliess">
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

// Pflichtangaben für den Verkauf an Verbraucher. Welche Felder je Warenart Pflicht sind: src/data/produktPruefung.ts.
function ProduktDetails({ produkt, grundpreis }: { produkt: Produkt; grundpreis: string | null }) {
  const zeilen: [string, string | null | undefined][] = [
    ["Inhalt", produkt.inhalt],
    ["Grundpreis", grundpreis],
    ["Preis", `${euro(produkt.vk)} inkl. ${produkt.mwstSatz} % MwSt.`],
    ["Zutaten", produkt.zutaten],
    ["Allergene", produkt.allergene],
    ["Inhaltsstoffe", produkt.inhaltsstoffe],
    ["Material", produkt.material],
    ["Pflege", produkt.pflege],
    ["Sicherheitshinweise", produkt.sicherheitshinweise],
    ["Herkunft", produkt.herkunft],
    ["Hersteller", `${produkt.hersteller.name}, ${produkt.hersteller.anschrift}`],
  ];
  return (
    <section className="mt-8" aria-labelledby="produktdetails">
      <h2 id="produktdetails" className="text-xl font-bold">Produktdetails</h2>
      <dl className="mt-3 divide-y divide-line rounded-card border border-line bg-surface text-fliess">
        {zeilen
          .filter((z): z is [string, string] => !!z[1])
          .map(([titel, wert]) => (
            <div key={titel} className="grid gap-1 px-4 py-3 sm:grid-cols-[10rem_1fr] sm:gap-4">
              <dt className="font-semibold">{titel}</dt>
              <dd className="text-ink-muted">{wert}</dd>
            </div>
          ))}
      </dl>
    </section>
  );
}
