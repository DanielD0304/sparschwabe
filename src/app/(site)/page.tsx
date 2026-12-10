import { ArrowRight, Check, HandCoins, Link2, MessageCircle, PackageOpen, Sparkles, Store } from "lucide-react";
import Link from "next/link";
import { EmpfehlenTeaser } from "@/components/EmpfehlenTeaser";
import { GewinnRechner } from "@/components/GewinnRechner";
import { BeispielAktionen, BeispielSammelLink, KampagnenTeaser } from "@/components/LiveInseln";
import { ProduktKarte } from "@/components/ProduktKarte";
import { Button } from "@/components/ui/button";
import { Abschnitt, Card, Container, Eyebrow } from "@/components/ui/misc";
import { FAQ } from "@/data/faq";
import { KATALOG, KATALOG_ANZEIGE, nurKontaktperson } from "@/data/produkte";
import { JsonLd } from "@/components/JsonLd";
import { BRAND, CLAIM, VEREINSEDITION_MIN_MENGE } from "@/lib/brand";
import type { Metadata } from "next";
import { SITE_URL, STANDARD_BESCHREIBUNG } from "@/lib/seo";
import { euro, euroGanz } from "@/lib/utils";
import { anteilSchnittText, anteilText } from "@/lib/vorlagen";
import { rechne } from "@/lib/berechnungen";

// Beispiel im Hero: 25 Leute × 8 Verkäufe – derselbe Rechenweg wie im Gewinnrechner (alle Produkte), damit beide gleich sind
const BEISPIEL = rechne({ gruppengroesse: 25, verkaeufeProPerson: 8, produktIds: KATALOG_ANZEIGE.map((p) => p.id) });
// Host für das WhatsApp-Beispiel (echte Domain im Betrieb)
const HOST = new URL(SITE_URL).host;
// Höchster Anteil, den Verwandte über einen Bestell-Link erreichen (WhatsApp-Beispiel)
const LINK_ANTEIL_MAX = Math.max(...KATALOG.filter((p) => !nurKontaktperson(p)).map((p) => p.gruppenanteil));

const SCHRITTE = [
  {
    icon: Store,
    titel: "Drei Wochen Bestellungen sammeln",
    text: "Aktion in fünf Minuten anlegen, dann Bestellungen sammeln: an der Haustür, beim Training, im Büro der Eltern – und per persönlichem Bestell-Link bei allen, die weiter weg wohnen.",
  },
  {
    icon: PackageOpen,
    titel: "Wir liefern genau das Bestellte",
    text: "Nach Bestellschluss packen wir alles in eine Lieferung – pro Person vorsortiert und beschriftet. Keine Ware vorab, keine Restware.",
  },
  {
    icon: HandCoins,
    titel: "Verteilen, kassieren, behalten",
    text: `Wir liefern alles an eure Kontaktperson. Jede:r bringt die Ware zu den eigenen Kund:innen und kassiert bar. ${anteilText()} pro Artikel bleiben bei euch, den Rest zahlt ihr uns nach Rechnung – bar oder per Überweisung, nie online.`,
  },
];

// Nur Eigenschaften, die wir selbst belegen können – kein Vergleich mit Zahlen anderer Anbieter.
const AUF_EINEN_BLICK: { titel: string; text: string }[] = [
  { titel: `${anteilText()} pro Artikel für eure Kasse`, text: `Je nach Produkt, ${anteilSchnittText()}. Bei jedem Produkt steht, was bei euch bleibt.` },
  { titel: "Kein Geld vorstrecken, keine Restware", text: "Ihr sammelt erst Bestellungen, wir kaufen danach genau die bestellte Menge ein. Bezahlt wird nach der Lieferung." },
  { titel: "Persönlicher Bestell-Link für jede:n", text: "Für Verwandte, die weiter weg wohnen: Link per WhatsApp schicken, die Bestellung zählt für die richtige Person." },
  { titel: "Eine Lieferung, pro Person vorsortiert", text: "Alles kommt zu eurer Kontaktperson – eine beschriftete Tüte pro Person. Ihr müsst nichts zählen." },
  { titel: "Live-Dashboard mit Rangliste", text: "Ihr seht jederzeit, wer wie viel verkauft hat und wie weit ihr vom Ziel entfernt seid." },
  { titel: `Eigenes Logo ab ${VEREINSEDITION_MIN_MENGE} Stück`, text: "Ausgewählte Produkte gibt es als Vereinsedition mit eurem Logo oder Jahrgangsmotiv." },
];

// Canonical nur hier – private Seiten (Dashboard, Sammel-Link, Admin) sollen nicht auf die Startseite verweisen.
export const metadata: Metadata = { alternates: { canonical: "/" } };

export default function Startseite() {
  return (
    <>
      <JsonLd
        daten={{
          "@context": "https://schema.org",
          "@graph": [
            { "@type": "Organization", "@id": `${SITE_URL}/#organisation`, name: BRAND, url: SITE_URL, logo: `${SITE_URL}/icon`, slogan: CLAIM, description: STANDARD_BESCHREIBUNG },
            { "@type": "WebSite", "@id": `${SITE_URL}/#website`, url: SITE_URL, name: BRAND, inLanguage: "de-DE", publisher: { "@id": `${SITE_URL}/#organisation` } },
          ],
        }}
      />
      {/* Hero */}
      <section className="relative overflow-hidden">
        <div aria-hidden className="absolute -right-40 -top-40 size-[34rem] rounded-full bg-primary-soft" />
        <div aria-hidden className="absolute -bottom-24 -left-24 size-72 rounded-full bg-money-soft" />
        <Container className="relative grid grid-cols-1 items-center gap-10 py-14 sm:py-20 lg:grid-cols-[1.2fr_1fr] lg:py-24">
          <div>
            <Eyebrow>Für Vereine, Schulklassen & Abijahrgänge</Eyebrow>
            <h1 className="mt-3 text-[2.6rem] font-extrabold leading-[1.02] sm:text-6xl lg:text-7xl">{CLAIM}</h1>
            <p className="mt-5 max-w-xl text-lg text-ink-muted sm:text-xl">
              Ihr verkauft gute Produkte im Bekanntenkreis. Pro Artikel bleiben{" "}
              <strong className="text-money">{anteilText()}</strong> bei euch. Ihr sammelt erst Bestellungen, wir liefern danach genau das Bestellte – keine Restware, kein Risiko.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Button asChild size="lg">
                <Link href="/aktion-starten">
                  Aktion starten <ArrowRight />
                </Link>
              </Button>
              <Button asChild size="lg" variant="secondary">
                <Link href="#rechner">Wie viel bringt das?</Link>
              </Button>
            </div>
          </div>
          <Card className="relative rotate-[-1.2deg] p-6 shadow-xl sm:p-8">
            <p className="text-sm font-semibold text-ink-muted">Beispiel: 25 Leute, je 8 Verkäufe</p>
            <p className="tabular mt-2 font-display text-5xl font-extrabold text-money sm:text-6xl">{euro(BEISPIEL.erloes)}</p>
            <p className="mt-1 text-ink-muted">für eure Kasse</p>
            <div className="mt-6 space-y-2 border-t border-line pt-5 text-fliess">
              <p className="tabular">{BEISPIEL.artikelGesamt} Artikel × Ø {euro(BEISPIEL.durchschnittAnteil)} Anteil</p>
              <p className="text-sm text-ink-muted">Ø = durchschnittlicher Anteil über alle Produkte (gerundet). Je nach Produkt bleiben {anteilText()} bei euch – genau vorgerechnet im Gewinnrechner.</p>
            </div>
          </Card>
        </Container>
      </section>

      {/* Erklärvideo direkt nach dem Einstieg */}
      <section aria-labelledby="video-titel" className="pb-14 sm:pb-20">
        <Container>
          <Eyebrow>In einer Minute erklärt</Eyebrow>
          <h2 id="video-titel" className="mt-2 text-3xl font-bold sm:text-4xl">So funktioniert {BRAND}</h2>
          <video controls playsInline preload="metadata" className="mt-6 aspect-video w-full rounded-card bg-ink shadow-xl">
            <source src="/video/sparschwabe-erklaert.mp4#t=0.1" type="video/mp4" />
            Dein Browser kann das Video nicht abspielen.{" "}
            <a href="/video/sparschwabe-erklaert.mp4" className="underline">
              Video herunterladen
            </a>
          </video>
        </Container>
      </section>

      {/* Drei Schritte */}
      <Abschnitt eyebrow="So einfach" titel="Drei Schritte bis zum Geld" className="bg-surface">
        <ol className="grid gap-5 md:grid-cols-3">
          {SCHRITTE.map((s, i) => (
            <li key={s.titel} className="relative rounded-card bg-sand/70 p-6">
              <span className="font-display text-6xl font-extrabold text-primary/25" aria-hidden>{i + 1}</span>
              <s.icon className="absolute right-6 top-6 size-8 text-primary" aria-hidden />
              <h3 className="mt-1 text-xl font-bold">{s.titel}</h3>
              <p className="mt-2 text-ink-muted">{s.text}</p>
            </li>
          ))}
        </ol>
        <Link href="/so-funktioniert-es" className="mt-6 inline-flex items-center gap-1 font-semibold text-primary hover:underline">
          Genauer erklärt <ArrowRight className="size-4" aria-hidden />
        </Link>
      </Abschnitt>

      {/* Persönliche Bestell-Links */}
      <section className="bg-ink py-14 text-white sm:py-20">
        <Container className="grid items-center gap-10 lg:grid-cols-2">
          <div>
            <p className="text-sm font-bold uppercase tracking-[0.12em] text-primary-auf-dunkel">Für Verwandte weiter weg</p>
            <h2 className="mt-2 text-3xl font-bold sm:text-4xl">Oma wohnt in Kiel? Kein Problem.</h2>
            <p className="mt-4 text-lg text-white/80">
              Jedes Kind, jedes Teammitglied bekommt einen eigenen <strong className="text-white">Bestell-Link</strong>. Einmal in die
              Familiengruppe geschickt, bestellt die Verwandtschaft direkt am Handy – ein Klick in der Bestätigungsmail, und die Bestellung zählt
              für euer Ziel.
            </p>
            <ul className="mt-6 space-y-3">
              {["Kein Zettelchaos: jede bestätigte Bestellung landet direkt im Dashboard", "Kommt mit in die Sammellieferung – dem richtigen Kind zugeordnet", "Ihr seht jede Bestellung live im Dashboard"].map((t) => (
                <li key={t} className="flex gap-3"><Check className="mt-0.5 size-5 shrink-0 text-money-auf-dunkel" aria-hidden />{t}</li>
              ))}
            </ul>
            <BeispielSammelLink />
          </div>
          {/* Handy-Mockup einer WhatsApp-Nachricht */}
          <div className="mx-auto w-full max-w-sm rounded-[2rem] border-8 border-white/10 bg-chat p-4 text-ink shadow-2xl">
            <div className="flex items-center gap-2 border-b border-black/10 pb-3 text-sm font-semibold">
              <MessageCircle className="size-5 text-whatsapp" aria-hidden /> Familie Weber 👨‍👩‍👧‍👦
            </div>
            <div className="mt-4 ml-auto max-w-[85%] rounded-2xl rounded-tr-sm bg-chat-eigen p-3 text-fliess shadow-sm">
              Hallo zusammen! Leas Mannschaft sammelt für neue Trikots ⚽ Das ist Leas Bestell-Link – von jedem Artikel gehen bis zu {euroGanz(LINK_ANTEIL_MAX)} in die Mannschaftskasse:
              <span className="mt-2 flex items-center gap-2 rounded-lg bg-white/70 p-2 text-sm">
                <Link2 className="size-4 shrink-0 text-primary" aria-hidden />
                <span className="truncate font-semibold text-primary">{HOST}/s/TSV7K2?t=lea-k8Pq3</span>
              </span>
              <span className="mt-1 block text-right text-xs text-ink-muted">18:42 ✓✓</span>
            </div>
            <div className="mt-3 max-w-[70%] rounded-2xl rounded-tl-sm bg-white p-3 text-fliess shadow-sm">
              Hab 2× Honig und den Kaffee genommen 😊
              <span className="mt-1 block text-right text-xs text-ink-muted">Oma Gisela · 18:51</span>
            </div>
          </div>
        </Container>
      </section>

      <KampagnenTeaser />

      {/* Rechner-Teaser */}
      <Abschnitt id="rechner" eyebrow="Gewinnrechner" titel="Wie viel bringt das für euch?" intro="Schiebt die Regler. Wir rechnen offen vor, nichts ist geschönt.">
        <GewinnRechner kompakt />
      </Abschnitt>

      {/* Produkte */}
      <Abschnitt
        eyebrow="Sortiment"
        titel="Produkte, die man gern verschenkt"
        intro="Keine Kühlung, lange haltbar, geschenktauglich – und in jeder Aktion immer das ganze Sortiment."
        className="bg-surface"
      >
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {KATALOG_ANZEIGE.slice(0, 4).map((p) => (
            <ProduktKarte key={p.id} produkt={p} />
          ))}
        </div>
        <Button asChild variant="secondary" className="mt-8">
          <Link href="/produkte">Alle {KATALOG_ANZEIGE.length} Produkte ansehen <ArrowRight /></Link>
        </Button>
      </Abschnitt>

      {/* Auf einen Blick – nur belegbare Eigenschaften, kein Zahlenvergleich mit anderen Anbietern */}
      <Abschnitt eyebrow="Auf einen Blick" titel="Das bekommt ihr bei uns" intro="Kurz zusammengefasst, was ihr von uns bekommt.">
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {AUF_EINEN_BLICK.map((p, i) => (
            <li key={p.titel} className="flex gap-3 rounded-card border border-line bg-surface p-5">
              <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-money-soft"><Check className="size-4 text-money" aria-hidden /></span>
              <div>
                <h3 className={i === 0 ? "tabular font-display text-lg font-bold text-money" : "text-lg font-bold"}>{p.titel}</h3>
                <p className="mt-1 text-fliess text-ink-muted">{p.text}</p>
              </div>
            </li>
          ))}
        </ul>
      </Abschnitt>

      {/* Beispielaktionen (nur im Demo-Modus) */}
      <BeispielAktionen />

      {/* Vereinsedition */}
      <section className="py-14 sm:py-20">
        <Container>
          <div className="grid items-center gap-6 rounded-card bg-primary p-8 text-white sm:p-12 lg:grid-cols-[1fr_auto]">
            <div>
              <p className="flex items-center gap-2 text-sm font-bold uppercase tracking-[0.12em] text-white/80"><Sparkles className="size-4" aria-hidden /> Vereinsedition</p>
              <h2 className="mt-2 text-3xl font-bold sm:text-4xl">Badeschlappen mit Vereinslogo oder Abi-Motto.</h2>
              <p className="mt-3 max-w-2xl text-lg text-white/85">Ab {VEREINSEDITION_MIN_MENGE} Stück personalisieren wir ausgewählte Produkte mit eurem Logo oder Jahrgangsmotiv – so wird die Aktion ganz eure.</p>
            </div>
            <Button asChild size="lg" className="bg-white text-primary hover:bg-sand">
              <Link href="/produkte?edition=1">Produkte mit Vereinsedition</Link>
            </Button>
          </div>
        </Container>
      </section>

      <EmpfehlenTeaser />

      {/* FAQ-Anriss */}
      <Abschnitt eyebrow="Häufige Fragen" titel="Kurz beantwortet" className="bg-surface">
        <div className="grid gap-3 md:grid-cols-2">
          {FAQ.slice(0, 4).map((f) => (
            <details key={f.frage} className="rounded-card border border-line bg-background p-5">
              <summary className="cursor-pointer text-lg font-semibold">{f.frage}</summary>
              <p className="mt-3 text-ink-muted">{f.antwort}</p>
            </details>
          ))}
        </div>
        <Link href="/faq" className="mt-6 inline-flex items-center gap-1 font-semibold text-primary hover:underline">
          Alle Fragen <ArrowRight className="size-4" aria-hidden />
        </Link>
      </Abschnitt>
    </>
  );
}
