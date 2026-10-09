"use client";

import { ArrowLeft, CalendarCheck, Check, KeyRound, Link2, PartyPopper, ShoppingBag, Target, X } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Betrag } from "@/components/Betrag";
import { KampagnenwegKarte } from "@/components/Kampagnenweg";
import { Countdown } from "@/components/Countdown";
import { Fortschritt } from "@/components/Fortschritt";
import { MitmachenLinkBox, SammelLinkBox } from "@/components/SammelLinkBox";
import { Button } from "@/components/ui/button";
import { Badge, Card, Container } from "@/components/ui/misc";
import { Fehlerzustand, Ladezustand } from "@/components/ui/zustaende";
import { AKTION_TYP_LABEL, type Aktion } from "@/data/types";
import { aktionKennzahlen, aktionPhase, lieferDatum, wegStand, PHASE_LABEL, PHASE_TON, type AktionPhase } from "@/lib/berechnungen";
import { useSeitentitel } from "@/lib/useSeitentitel";
import { cn, datum, euro, euroGanz, zahl } from "@/lib/utils";
import type { DashboardDaten } from "@/data/api";
import { ablage, apiSenden, useApi } from "@/lib/useApi";
import { BestellTabelle } from "./BestellTabelle";
import { HaustuerErfassung } from "./HaustuerErfassung";
import { TeamListe } from "./TeamListe";
import { VerwaltungslinkErneuern } from "./VerwaltungslinkErneuern";
import { ProduktUebersicht, Rangliste, Verlauf, Verteilung } from "./Auswertungen";

const TABS = [
  { id: "uebersicht", label: "Übersicht" },
  { id: "team", label: "Team" },
  { id: "bestellungen", label: "Bestellungen" },
  { id: "verteilung", label: "Packliste" },
] as const;
type TabId = (typeof TABS)[number]["id"];

export default function DashboardPage() {
  return (
    <Suspense fallback={<Container className="py-10"><Ladezustand zeilen={4} /></Container>}>
      <Dashboard />
    </Suspense>
  );
}

function Dashboard() {
  const { code } = useParams<{ code: string }>();
  const params = useSearchParams();
  const router = useRouter();
  // Verwaltungslink: ?k=… aus der URL, sonst auf diesem Gerät gemerkt. Admins kommen auch ohne rein.
  const merk = `sparschwabe:verwaltung:${code.toUpperCase()}`;
  const [token, setToken] = useState<string | null | undefined>(undefined);
  useEffect(() => setToken(params.get("k") ?? ablage.lesen<string>(merk)), [params, merk]);
  const { daten, fehler, laedt, neuLaden } = useApi<DashboardDaten>(
    token === undefined ? null : `/api/aktionen/${code}${token ? `?k=${encodeURIComponent(token)}` : ""}`,
    { intervall: 5_000 }, // neue Bestellungen von anderen Geräten erscheinen nach wenigen Sekunden
  );
  useEffect(() => {
    if (daten && token) ablage.schreiben(merk, token);
  }, [daten, token, merk]);
  const [tab, setTab] = useState<TabId>("uebersicht");
  const [neuBanner, setNeuBanner] = useState(params.get("neu") === "1");
  const [wahlFehler, setWahlFehler] = useState<string | null>(null);
  const aktion = daten?.aktion;
  useSeitentitel(aktion ? `Dashboard ${aktion.gruppenname}` : fehler ? "Kein Zugriff" : undefined);

  if (!daten || !aktion) {
    if (laedt || token === undefined) return <Container className="py-10"><Ladezustand zeilen={4} /></Container>;
    return (
      <Container className="py-16">
        <Fehlerzustand
          titel={fehler?.status === 404 ? "Kein Zugriff auf dieses Dashboard" : "Das Dashboard konnte nicht geladen werden"}
          text={
            fehler?.status === 404
              ? "Das Dashboard öffnet sich nur über den Verwaltungslink aus der Bestätigungs-E-Mail. Wurde der Link erneuert, gilt nur noch der neueste."
              : fehler?.text
          }
          aktion={
            <div className="flex flex-wrap justify-center gap-2">
              <Button asChild><Link href={`/aktion/link-anfordern?code=${encodeURIComponent(code.toUpperCase())}`}>Link verloren? Neuen anfordern</Link></Button>
              <Button asChild variant="secondary"><Link href="/">Zur Startseite</Link></Button>
            </div>
          }
        />
      </Container>
    );
  }

  const k = aktionKennzahlen(aktion, daten.bestellungen);
  const weg = wegStand(aktion, k, daten.kampagnen);
  const bestellungen = daten.bestellungen;
  const wegWaehlen = async (abArtikeln: number, spur: string) => {
    setWahlFehler(null);
    try {
      await apiSenden(`/api/aktionen/${aktion.code}/weg`, "POST", { k: token, abArtikeln, spur });
      await neuLaden();
    } catch (e) {
      setWahlFehler(e instanceof Error ? e.message : "Das hat nicht geklappt.");
    }
  };
  // Neuer Verwaltungslink: merken und in der Adresszeile tauschen (der alte ist auf dem Server schon gesperrt).
  const linkErneuert = (neu: string) => {
    ablage.schreiben(merk, neu);
    setToken(neu);
    router.replace(`/aktion/${aktion.code}?k=${encodeURIComponent(neu)}`, { scroll: false });
  };
  const phase = aktionPhase(aktion);
  const sammeln = phase === "sammeln" || phase === "vorbereitung";

  return (
    <>
      <div className="border-b border-line bg-sand/60">
        <Container className="py-6 sm:py-10">
          <Link href="/" className="inline-flex items-center gap-1 text-sm font-semibold text-ink-muted hover:text-primary">
            <ArrowLeft className="size-4" aria-hidden /> {aktion.code}
          </Link>
          <div className="mt-3 flex flex-wrap gap-2">
            <Badge>{AKTION_TYP_LABEL[aktion.typ]}</Badge>
            <Badge ton={PHASE_TON[phase]}>{PHASE_LABEL[phase]}</Badge>
          </div>
          <h1 className="mt-2 text-3xl font-bold sm:text-5xl">{aktion.gruppenname}</h1>
          <p className="mt-1 text-lg text-ink-muted">sammelt für: <span className="font-semibold text-ink">{aktion.projekt}</span></p>
        </Container>
      </div>

      <Container className="py-6 sm:py-10">
        {neuBanner && (
          <div role="status" className="mb-6 flex items-start gap-3 rounded-[var(--radius-card)] border border-money/30 bg-money-soft p-5">
            <PartyPopper className="mt-0.5 size-6 shrink-0 text-money" aria-hidden />
            <div className="flex-1">
              <p className="font-bold text-money">Eure Aktion ist angelegt!</p>
              <p className="mt-1 text-[15px]">
                Aktionscode <strong className="tabular">{aktion.code}</strong>. Als Nächstes: den <strong>Mitmachen-Link</strong> (Tab
                „Team“) in die Gruppe schicken – jede:r trägt sich ein und bekommt den eigenen Bestell-Link. Nach Bestellschluss am{" "}
                {datum(aktion.endDatum)} liefern wir alles in einer Lieferung an {aktion.kontakt.name}, pro Person vorsortiert. Eure
                Bestellenden zahlen bar bei der Übergabe; unsere Rechnung zahlst du danach bar oder per Überweisung.
              </p>
              <p className="mt-3 flex items-start gap-2 rounded-xl bg-white/70 p-3 text-sm">
                <KeyRound className="mt-0.5 size-4 shrink-0 text-money" aria-hidden />
                <span>
                  <strong>Diese Seite ist euer Verwaltungslink</strong> – speichert sie als Lesezeichen. Wir haben ihn auch an{" "}
                  {aktion.kontakt.email} geschickt. Nicht weiterleiten: Wer ihn hat, sieht alle Bestellungen.
                </span>
              </p>
            </div>
            <button
              type="button"
              aria-label="Hinweis schließen"
              className="rounded-full p-1 hover:bg-white/60"
              onClick={() => { setNeuBanner(false); router.replace(`/aktion/${aktion.code}${token ? `?k=${encodeURIComponent(token)}` : ""}`, { scroll: false }); }}
            >
              <X className="size-5" />
            </button>
          </div>
        )}

        {/* Kennzahlen */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.6fr_1fr]">
          <Card className="p-6 sm:p-8">
            <p className="text-sm font-semibold uppercase tracking-wider text-ink-muted">Euer Erlös bisher</p>
            <div className="mt-1 flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
              <Betrag wert={k.gruppenanteil} className="font-display text-5xl font-extrabold text-money sm:text-6xl" />
              <span className="tabular pb-2 text-ink-muted">Ziel: <strong className="text-ink">{euroGanz(aktion.zielbetrag)}</strong></span>
            </div>
            <Fortschritt anteil={k.fortschritt} groesse="lg" label="Fortschritt zum Zielbetrag" className="mt-4" />
            <p className="tabular mt-2 text-[15px] font-semibold">
              {k.fortschritt >= 1 ? (
                <span className="text-money">🎉 Ziel erreicht – {Math.round(k.fortschritt * 100)} %! {euro(k.gruppenanteil - aktion.zielbetrag)} über dem Ziel.</span>
              ) : (
                <>{Math.round(k.fortschritt * 100)} % geschafft · noch <span className="text-primary">{euro(k.restZumZiel)}</span></>
              )}
            </p>
            <dl className="mt-6 grid grid-cols-3 gap-3 border-t border-line pt-5">
              <Kennzahl icon={ShoppingBag} label="Artikel bestellt" wert={<Betrag wert={k.artikel} format="zahl" />} />
              <Kennzahl icon={Target} label="Bestellungen" wert={<Betrag wert={k.bestellungen} format="zahl" />} />
              <Kennzahl icon={Link2} label="Über Sammel-Link" wert={<span className="tabular">{euro(k.ueberSammellink.gruppenanteil)}</span>} />
            </dl>
          </Card>

          <div className="flex min-w-0 flex-col gap-4">
            <AblaufKarte aktion={aktion} phase={phase} artikel={k.artikel} />
            {sammeln && <SammelLinkBox aktion={aktion} />}
          </div>
        </div>

        {weg && (
          <div className="mt-6">
            {/* Wählen geht bis zur Abrechnung; danach ist der Weg fest. */}
            {wahlFehler && <p role="alert" className="mb-3 rounded-xl bg-danger-soft p-3 text-sm font-medium text-danger">{wahlFehler}</p>}
            <KampagnenwegKarte stand={weg} onWaehlen={phase !== "abgeschlossen" ? wegWaehlen : undefined} />
          </div>
        )}

        {/* Tabs */}
        <div role="tablist" aria-label="Dashboard-Bereiche" className="mt-10 flex gap-1 overflow-x-auto border-b border-line">
          {TABS.map((t) => (
            <button
              key={t.id}
              role="tab"
              id={`tab-${t.id}`}
              aria-selected={tab === t.id}
              aria-controls={`panel-${t.id}`}
              onClick={() => setTab(t.id)}
              className={cn(
                "-mb-px shrink-0 border-b-3 px-4 py-3 font-semibold transition-colors",
                tab === t.id ? "border-primary text-ink" : "border-transparent text-ink-muted hover:text-ink",
              )}
            >
              {t.label}
              {t.id === "bestellungen" && <span className="tabular ml-1.5 rounded-full bg-sand px-2 py-0.5 text-xs">{bestellungen.length}</span>}
            </button>
          ))}
        </div>

        <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="pt-6">
          {tab === "uebersicht" && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <Card>
                <h2 className="text-xl font-bold">Rangliste</h2>
                <p className="mb-4 text-sm text-ink-muted">Wer hat am meisten für die Gruppe geholt?</p>
                <Rangliste k={k} />
              </Card>
              <div className="flex min-w-0 flex-col gap-6">
                <Card>
                  <h2 className="text-xl font-bold">Verlauf</h2>
                  <p className="mb-4 text-sm text-ink-muted">Erlös für euch pro Tag</p>
                  <Verlauf aktion={aktion} bestellungen={bestellungen} />
                </Card>
                <Card>
                  <h2 className="mb-4 text-xl font-bold">Eure Produkte</h2>
                  <ProduktUebersicht k={k} />
                </Card>
              </div>
            </div>
          )}
          {tab === "team" && (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_1.2fr]">
              <div className="space-y-4">
                {sammeln && <MitmachenLinkBox aktion={aktion} />}
                <p className="text-sm text-ink-muted">
                  {aktion.teilnehmer.length} von ca. {aktion.teilnehmerGeplant ?? "?"} Teilnehmenden haben sich eingetragen.
                </p>
              </div>
              <TeamListe aktion={aktion} k={k} />
            </div>
          )}
          {tab === "bestellungen" && (
            <div className="space-y-6">
              {phase === "sammeln" && <HaustuerErfassung aktion={aktion} token={token ?? null} onGespeichert={neuLaden} />}
              <BestellTabelle
                aktion={aktion}
                bestellungen={bestellungen}
                weitere={daten.weitereBestellungen}
                token={token ?? null}
                verwaltbar={phase === "sammeln"}
                onGeaendert={neuLaden}
              />
            </div>
          )}
          {tab === "verteilung" && (
            <div>
              <h2 className="text-xl font-bold">Packliste: Wer bekommt welche Ware?</h2>
              <p className="mb-4 mt-1 text-[15px] text-ink-muted">
                So packen wir eure Lieferung nach Bestellschluss: eine Tüte pro Person, mit Namen beschriftet – inklusive der
                Sammel-Link-Bestellungen. Jede:r bringt die Ware zu den eigenen Kund:innen und kassiert bar bei der Übergabe.
                Insgesamt {zahl(k.artikel)} Artikel{sammeln ? " (Stand heute, kann sich bis zum Bestellschluss noch ändern)" : ""}.
              </p>
              <Verteilung aktion={aktion} bestellungen={bestellungen} />
            </div>
          )}
        </div>

        <VerwaltungslinkErneuern aktion={aktion} token={token ?? null} onNeu={linkErneuert} />
      </Container>
    </>
  );
}

function Kennzahl({ icon: Icon, label, wert }: { icon: typeof ShoppingBag; label: string; wert: React.ReactNode }) {
  return (
    <div>
      <dt className="flex items-center gap-1.5 text-xs text-ink-muted sm:text-sm">
        <Icon className="hidden size-4 sm:block" aria-hidden /> {label}
      </dt>
      <dd className="mt-1 font-display text-xl font-bold sm:text-2xl">{wert}</dd>
    </div>
  );
}

const ABLAUF: { phase: AktionPhase; titel: string }[] = [
  { phase: "sammeln", titel: "Bestellungen sammeln" },
  { phase: "lieferung", titel: "Wir packen & liefern" },
  { phase: "abgeschlossen", titel: "Verteilen & abrechnen" },
];

// Zeigt, wo die Aktion im Ablauf steht: sammeln → Bestellschluss/Lieferung → verteilen & abrechnen.
function AblaufKarte({ aktion, phase, artikel }: { aktion: Aktion; phase: AktionPhase; artikel: number }) {
  const aktuell = phase === "vorbereitung" ? -1 : ABLAUF.findIndex((s) => s.phase === phase);
  return (
    <Card>
      <p className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-ink-muted">
        <CalendarCheck className="size-4" aria-hidden />
        {phase === "sammeln" ? "Bestellschluss in" : phase === "vorbereitung" ? "Start der Aktion" : "Ablauf"}
      </p>
      {phase === "sammeln" && <Countdown ende={aktion.endDatum} className="mt-3" />}
      {phase === "vorbereitung" && <p className="mt-2 text-[15px]">Am {datum(aktion.startDatum)} geht es los.</p>}
      {phase === "lieferung" && (
        <p className="mt-2 text-[15px]">
          Bestellschluss war am {datum(aktion.endDatum)}. Wir packen <strong className="tabular">{zahl(artikel)} Artikel</strong>, vorsortiert pro
          Person – Ankunft bei {aktion.kontakt.name} voraussichtlich bis <strong>{datum(lieferDatum(aktion))}</strong>.
        </p>
      )}
      {phase === "abgeschlossen" && (
        <p className="mt-2 text-[15px]">Geliefert und verteilt. Euer Anteil wird innerhalb von 14 Tagen nach Abrechnung überwiesen.</p>
      )}
      <ol className="mt-4 space-y-2 border-t border-line pt-4">
        {ABLAUF.map((s, i) => {
          const fertig = i < aktuell || phase === "abgeschlossen";
          const jetzt = i === aktuell && phase !== "abgeschlossen";
          return (
            <li key={s.phase} className="flex items-center gap-2.5 text-[15px]" aria-current={jetzt ? "step" : undefined}>
              <span
                className={cn(
                  "grid size-6 shrink-0 place-items-center rounded-full text-xs font-bold",
                  fertig ? "bg-money text-white" : jetzt ? "bg-primary text-white" : "bg-sand text-ink-muted",
                )}
                aria-hidden
              >
                {fertig ? <Check className="size-3.5" strokeWidth={3} /> : i + 1}
              </span>
              <span className={cn(jetzt ? "font-semibold" : fertig ? "text-ink-muted" : "text-ink-muted")}>{s.titel}</span>
              {i === 0 && <span className="tabular ml-auto text-sm text-ink-muted">bis {datum(aktion.endDatum)}</span>}
              {i === 1 && <span className="tabular ml-auto text-sm text-ink-muted">~{datum(lieferDatum(aktion))}</span>}
            </li>
          );
        })}
      </ol>
    </Card>
  );
}
