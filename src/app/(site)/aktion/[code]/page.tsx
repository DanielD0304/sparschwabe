"use client";

import { ArrowLeft, CalendarCheck, Check, ClipboardCheck, FileDown, KeyRound, Loader2, Link2, Mail, MapPin, PartyPopper, Phone, ShoppingBag, Target, Truck, UserRound, X } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Betrag } from "@/components/Betrag";
import { KampagnenwegKarte } from "@/components/Kampagnenweg";
import { LieferadresseFormular } from "@/components/LieferadresseFormular";
import { Countdown } from "@/components/Countdown";
import { Fortschritt } from "@/components/Fortschritt";
import { absolut, MitmachenLinkBox } from "@/components/SammelLinkBox";
import { Button } from "@/components/ui/button";
import { Feld, Input } from "@/components/ui/form";
import { Badge, Card, Container } from "@/components/ui/misc";
import { Fehlerzustand, Ladezustand } from "@/components/ui/zustaende";
import { Hinweis } from "@/components/ui/hinweis";
import { AKTION_TYP_LABEL, type Aktion, type AktionStatus } from "@/data/types";
import { aktionKennzahlen, aktionPhase, aktionStatus, lieferDatum, STATUS_LABEL, STATUS_TON, wegStand } from "@/lib/berechnungen";
import { adresseZeilen } from "@/lib/lieferadresse";
import { useSeitentitel } from "@/lib/useSeitentitel";
import { cn, datum, euro, euroGanz, zahl } from "@/lib/utils";
import type { DashboardDaten } from "@/data/api";
import { ablage, apiSenden, useApi } from "@/lib/useApi";
import { Abrechnung } from "./Abrechnung";
import { BestellTabelle } from "./BestellTabelle";
import { HaustuerErfassung } from "./HaustuerErfassung";
import { Materialien } from "./Materialien";
import { StartAssistent } from "./StartAssistent";
import { TeamListe } from "./TeamListe";
import { Uebergabe } from "./Uebergabe";
import { VerwaltungslinkErneuern } from "./VerwaltungslinkErneuern";
import { ProduktUebersicht, Rangliste, Verlauf, Verteilung } from "./Auswertungen";

const TABS = [
  { id: "uebergabe", label: "Übergabe" }, // nur ab Lieferung (Paket 13)
  { id: "uebersicht", label: "Übersicht" },
  { id: "team", label: "Team" },
  { id: "bestellungen", label: "Bestellungen" },
  { id: "materialien", label: "Materialien" }, // nur solange gesammelt wird (Paket 14)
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
  // ?tab=… öffnet einen Bereich direkt (z. B. „materialien“ beim Zurückkommen aus einer Druckvorlage)
  const [tab, setTab] = useState<TabId>(() => TABS.find((t) => t.id === params.get("tab"))?.id ?? "uebersicht");
  // Ab Lieferung öffnet das Dashboard einmalig direkt die Übergabeliste
  const mitUebergabe = !!daten?.uebergabe;
  const [uebergabeGezeigt, setUebergabeGezeigt] = useState(false);
  useEffect(() => {
    if (mitUebergabe && !uebergabeGezeigt) {
      setTab("uebergabe");
      setUebergabeGezeigt(true);
    }
    if (!mitUebergabe && tab === "uebergabe") setTab("uebersicht"); // Status zurückgesetzt
  }, [mitUebergabe, uebergabeGezeigt, tab]);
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
  const status = aktionStatus(aktion);
  const sammeln = phase === "sammeln" || phase === "vorbereitung";
  const sichtbar = TABS.filter((t) => (t.id !== "uebergabe" || daten.uebergabe) && (t.id !== "materialien" || sammeln));
  const aktiverTab: TabId = sichtbar.some((t) => t.id === tab) ? tab : "uebersicht";
  // Sprung aus dem Start-Assistenten: Tab öffnen bzw. zur Lieferadresse scrollen
  const zuZiel = (ziel: TabId | "lieferadresse") => {
    if (ziel !== "lieferadresse") setTab(ziel);
    requestAnimationFrame(() => document.getElementById(ziel === "lieferadresse" ? "lieferadresse" : "dashboard-tabs")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  return (
    <>
      <div className="border-b border-line bg-sand/60">
        <Container className="py-6 sm:py-10">
          <Link href="/" className="inline-flex items-center gap-1 text-sm font-semibold text-ink-muted hover:text-primary">
            <ArrowLeft className="size-4" aria-hidden /> {aktion.code}
          </Link>
          <div className="mt-3 flex flex-wrap gap-2">
            <Badge>{AKTION_TYP_LABEL[aktion.typ]}</Badge>
            <Badge ton={STATUS_TON[status]}>{STATUS_LABEL[status]}</Badge>
          </div>
          <h1 className="mt-2 text-3xl font-bold sm:text-5xl">{aktion.gruppenname}</h1>
          <p className="mt-1 text-lg text-ink-muted">sammelt für: <span className="font-semibold text-ink">{aktion.projekt}</span></p>
        </Container>
      </div>

      <Container className="py-6 sm:py-10">
        {neuBanner && (
          <div role="status" className="mb-6 flex items-start gap-3 rounded-card border border-money/30 bg-money-soft p-5">
            <PartyPopper className="mt-0.5 size-6 shrink-0 text-money" aria-hidden />
            <div className="flex-1">
              <p className="font-bold text-money">Eure Aktion ist angelegt!</p>
              <p className="mt-1 text-fliess">
                Aktionscode <strong className="tabular">{aktion.code}</strong>. Als Nächstes: euren <strong>Mitmachen-Link</strong>{" "}
                <Link href={`/mitmachen/${aktion.code}`} target="_blank" className="break-all font-semibold text-primary underline">{absolut(`/mitmachen/${aktion.code}`)}</Link>{" "}
                in die Gruppe schicken – jede:r trägt sich dort ein und bekommt den eigenen Bestell-Link. Nach Bestellschluss am{" "}
                {datum(aktion.endDatum)} liefern wir alles in einer Lieferung an {aktion.kontakt.name}, pro Person vorsortiert. Eure
                Bestellenden zahlen bar bei der Übergabe; unsere Rechnung zahlst du danach bar oder per Überweisung.
              </p>
              <p className="mt-3 flex items-start gap-2 rounded-feld bg-white/70 p-3 text-sm">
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
        {/* Direkt nach dem Anlegen: Gruppen-Link zum Teilen gleich unter dem Hinweis, nicht erst im Tab „Team“ */}
        {neuBanner && sammeln && <MitmachenLinkBox aktion={aktion} className="mb-6" />}

        {/* Nach Bestellschluss: Übersicht als PDF prüfen, bevor die Rechnung bezahlt wird */}
        {!sammeln && status !== "storniert" && (
          <div className="mb-6 flex flex-col gap-4 rounded-card border-2 border-warning/40 bg-warning-soft p-5 sm:flex-row sm:items-center">
            <ClipboardCheck className="size-8 shrink-0 text-ink" aria-hidden />
            <div className="flex-1">
              <p className="font-bold">{status === "abgeschlossen" ? "Eure Aktion ist abgeschlossen." : "Der Bestellschluss ist vorbei."} Bitte prüft jetzt alles.</p>
              <p className="mt-1 text-fliess">
                Ladet die Aktionsübersicht als PDF herunter, geht sie noch einmal in Ruhe durch und prüft alles auf Richtigkeit: Namen,
                Artikel, Mengen und Beträge. Stimmt etwas nicht, meldet euch bei uns.
              </p>
            </div>
            <Button asChild className="shrink-0"><a href={uebersichtPdf(aktion.code, token)}><FileDown /> PDF herunterladen</a></Button>
          </div>
        )}

        {daten.start && <StartAssistent aktion={aktion} daten={daten.start} token={token ?? null} onGeaendert={neuLaden} onZiel={zuZiel} />}

        {/* Kennzahlen */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.6fr_1fr]">
          <Card className="p-6 sm:p-8">
            <p className="text-sm font-semibold uppercase tracking-wider text-ink-muted">Euer Erlös bisher</p>
            <div className="mt-1 flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
              <Betrag wert={k.gruppenanteil} className="font-display text-5xl font-extrabold text-money sm:text-6xl" />
              <span className="tabular pb-2 text-ink-muted">Ziel: <strong className="text-ink">{euroGanz(aktion.zielbetrag)}</strong></span>
            </div>
            <Fortschritt anteil={k.fortschritt} groesse="lg" label="Fortschritt zum Zielbetrag" className="mt-4" />
            <p className="tabular mt-2 text-fliess font-semibold">
              {k.fortschritt >= 1 ? (
                <span className="text-money">🎉 Ziel erreicht – {Math.round(k.fortschritt * 100)} %! {euro(k.gruppenanteil - aktion.zielbetrag)} über dem Ziel.</span>
              ) : (
                <>{Math.round(k.fortschritt * 100)} % geschafft · noch <span className="text-primary">{euro(k.restZumZiel)}</span></>
              )}
            </p>
            <dl className="mt-6 grid grid-cols-3 gap-3 border-t border-line pt-5">
              <Kennzahl icon={ShoppingBag} label="Artikel bestellt" wert={<Betrag wert={k.artikel} format="zahl" />} />
              <Kennzahl icon={Target} label="Bestellungen" wert={<Betrag wert={k.bestellungen} format="zahl" />} />
              <Kennzahl icon={Link2} label="Online bestellt" wert={<span className="tabular">{euro(k.ueberSammellink.gruppenanteil)}</span>} />
            </dl>
          </Card>

          <div className="flex min-w-0 flex-col gap-4">
            <AblaufKarte aktion={aktion} status={status} artikel={k.artikel} />
            {status !== "storniert" && status !== "abgeschlossen" && (
              <LieferadresseKarte
                aktion={aktion}
                status={status}
                onSpeichern={async (lieferadresse) => {
                  try {
                    await apiSenden(`/api/aktionen/${aktion.code}/lieferadresse`, "POST", { k: token, lieferadresse });
                    await neuLaden();
                    return null;
                  } catch (e) {
                    return e instanceof Error ? e.message : "Das hat nicht geklappt.";
                  }
                }}
              />
            )}
            {daten.ansprechpartner && <AnsprechpartnerKarte person={daten.ansprechpartner} />}
            {sammeln && <MitmachenLinkBox aktion={aktion} />}
            <UebersichtPdfKarte code={aktion.code} token={token ?? null} />
            {token && <PasswortKarte code={aktion.code} token={token} gesetzt={daten.passwortGesetzt} onGeaendert={neuLaden} />}
          </div>
        </div>

        {weg && (
          <div className="mt-6">
            {/* Wählen geht bis zur Abrechnung; danach ist der Weg fest. */}
            {wahlFehler && <Hinweis ton="fehler" className="mb-3">{wahlFehler}</Hinweis>}
            <KampagnenwegKarte stand={weg} onWaehlen={phase !== "abgeschlossen" && phase !== "storniert" ? wegWaehlen : undefined} />
          </div>
        )}

        {status !== "storniert" && status !== "vorbereitung" && (
          <div className="mt-6">
            <Abrechnung aktion={aktion} status={status} abrechnung={daten.abrechnung} rechnungen={daten.rechnungen} token={token ?? null} />
          </div>
        )}

        {/* Tabs */}
        <div id="dashboard-tabs" role="tablist" aria-label="Dashboard-Bereiche" className="mt-10 flex scroll-mt-4 gap-1 overflow-x-auto border-b border-line">
          {sichtbar.map((t) => (
            <button
              key={t.id}
              role="tab"
              id={`tab-${t.id}`}
              aria-selected={aktiverTab === t.id}
              aria-controls={`panel-${t.id}`}
              onClick={() => setTab(t.id)}
              className={cn(
                "-mb-px shrink-0 border-b-3 px-4 py-3 font-semibold transition-colors",
                aktiverTab === t.id ? "border-primary text-ink" : "border-transparent text-ink-muted hover:text-ink",
              )}
            >
              {t.label}
              {t.id === "bestellungen" && <span className="tabular ml-1.5 rounded-full bg-sand px-2 py-0.5 text-xs">{bestellungen.length}</span>}
            </button>
          ))}
        </div>

        <div role="tabpanel" id={`panel-${aktiverTab}`} aria-labelledby={`tab-${aktiverTab}`} className="pt-6">
          {aktiverTab === "uebergabe" && daten.uebergabe && (
            <Uebergabe aktion={aktion} liste={daten.uebergabe} abhaken={daten.abhaken} token={token ?? null} onGeaendert={neuLaden} />
          )}
          {aktiverTab === "uebersicht" && (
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
          {aktiverTab === "team" && (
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
          {aktiverTab === "bestellungen" && (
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
          {aktiverTab === "materialien" && <Materialien aktion={aktion} token={token ?? null} />}
          {aktiverTab === "verteilung" && (
            <div>
              <h2 className="text-xl font-bold">Packliste: Wer bekommt welche Ware?</h2>
              <p className="mb-4 mt-1 text-fliess text-ink-muted">
                So packen wir eure Lieferung nach Bestellschluss: eine Tüte pro Person, mit Namen beschriftet – inklusive der
                Online-Bestellungen über eure Bestell-Links. Jede:r bringt die Ware zu den eigenen Kund:innen und kassiert bar bei der Übergabe.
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

// Schritte im Ablauf; Index je Status = aktueller Schritt (vorbereitung = vor dem ersten).
const ABLAUF = ["Bestellungen sammeln", "Einkauf & Packen", "Lieferung an euch", "Verteilen & abrechnen"] as const;
const SCHRITT: Record<AktionStatus, number> = {
  vorbereitung: -1,
  laufend: 0,
  pausiert: 0,
  bestellschluss: 1,
  eingekauft: 2,
  geliefert: 3,
  bezahlt: 3,
  abgeschlossen: 4,
  storniert: -1,
};

// Zeigt, wo die Aktion steht: Countdown bis Bestellschluss, danach Liefertermin und Lieferstatus.
const uebersichtPdf = (code: string, token: string | null | undefined) =>
  `/api/aktionen/${code}/uebersicht?download=1${token ? `&k=${encodeURIComponent(token)}` : ""}`;

// Alles zur Aktion als PDF – zum Prüfen und Ablegen (src/server/aktionPdf.ts)
function UebersichtPdfKarte({ code, token }: { code: string; token: string | null }) {
  return (
    <Card>
      <p className="flex items-center gap-2 font-bold"><FileDown className="size-5 text-primary" aria-hidden /> Aktionsübersicht als PDF</p>
      <p className="mt-1 text-sm text-ink-muted">
        Alles auf einen Blick: Angaben, Ergebnis, Produkte, Teilnehmende und jede Bestellung. Bitte vor dem Bezahlen der Rechnung
        noch einmal durchgehen und auf Richtigkeit prüfen.
      </p>
      <Button asChild variant="secondary" className="mt-3 w-full"><a href={uebersichtPdf(code, token)}>PDF herunterladen</a></Button>
    </Card>
  );
}

// Passwort für die Anmeldung mit Aktionscode (/aktion/anmelden) – nur über den Verwaltungslink, nie über eine Admin-Sitzung
function PasswortKarte({ code, token, gesetzt, onGeaendert }: { code: string; token: string; gesetzt: boolean; onGeaendert: () => void }) {
  const [offen, setOffen] = useState(false);
  const [passwort, setPasswort] = useState("");
  const [wiederholung, setWiederholung] = useState("");
  const [meldung, setMeldung] = useState<{ ton: "erfolg" | "fehler"; text: string } | null>(null);
  const [sendet, setSendet] = useState(false);

  const speichern = async (e: React.FormEvent) => {
    e.preventDefault();
    if (passwort !== wiederholung) return setMeldung({ ton: "fehler", text: "Die beiden Passwörter stimmen nicht überein." });
    setSendet(true);
    setMeldung(null);
    try {
      await apiSenden(`/api/aktionen/${code}/passwort`, "POST", { k: token, passwort });
      setMeldung({ ton: "erfolg", text: `Gespeichert. Ab jetzt könnt ihr euch unter „Mein Dashboard“ mit ${code} und diesem Passwort anmelden.` });
      setPasswort("");
      setWiederholung("");
      setOffen(false);
      onGeaendert();
    } catch (err) {
      setMeldung({ ton: "fehler", text: err instanceof Error ? err.message : "Das hat nicht geklappt." });
    } finally {
      setSendet(false);
    }
  };
  const entfernen = async () => {
    setSendet(true);
    try {
      await apiSenden(`/api/aktionen/${code}/passwort`, "DELETE", { k: token });
      setMeldung({ ton: "erfolg", text: "Passwort entfernt. Ins Dashboard kommt ihr jetzt nur noch über den Verwaltungslink." });
      onGeaendert();
    } catch (err) {
      setMeldung({ ton: "fehler", text: err instanceof Error ? err.message : "Das hat nicht geklappt." });
    } finally {
      setSendet(false);
    }
  };

  return (
    <Card>
      <p className="flex items-center gap-2 font-bold"><KeyRound className="size-5 text-primary" aria-hidden /> Anmelden ohne Mail-Link</p>
      <p className="mt-1 text-sm text-ink-muted">
        {gesetzt
          ? <>Ein Passwort ist festgelegt. Unter <Link href={`/aktion/anmelden?code=${code}`} className="font-semibold text-primary hover:underline">Mein Dashboard</Link> meldet ihr euch mit dem Aktionscode <strong>{code}</strong> und dem Passwort an.</>
          : <>Legt ein Passwort fest, dann kommt ihr unter „Mein Dashboard“ mit dem Aktionscode <strong>{code}</strong> und dem Passwort hierher – ohne die Mail zu suchen.</>}
      </p>
      {meldung && <Hinweis ton={meldung.ton} className="mt-3">{meldung.text}</Hinweis>}
      {offen ? (
        <form onSubmit={speichern} className="mt-3 space-y-3">
          {/* Benutzername für Passwortmanager */}
          <input type="text" name="username" autoComplete="username" value={code} readOnly hidden />
          <Feld id="pw-neu" label="Neues Passwort" hinweis="Mindestens 8 Zeichen.">
            <Input type="password" autoComplete="new-password" value={passwort} onChange={(e) => setPasswort(e.target.value)} />
          </Feld>
          <Feld id="pw-wdh" label="Passwort wiederholen">
            <Input type="password" autoComplete="new-password" value={wiederholung} onChange={(e) => setWiederholung(e.target.value)} />
          </Feld>
          <div className="flex gap-2">
            <Button type="submit" disabled={sendet} className="flex-1">{sendet ? <Loader2 className="animate-spin" /> : "Speichern"}</Button>
            <Button type="button" variant="ghost" onClick={() => setOffen(false)}>Abbrechen</Button>
          </div>
        </form>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button variant="secondary" className="flex-1" onClick={() => { setOffen(true); setMeldung(null); }}>{gesetzt ? "Passwort ändern" : "Passwort festlegen"}</Button>
          {gesetzt && <Button variant="ghost" onClick={entfernen} disabled={sendet}>Entfernen</Button>}
        </div>
      )}
    </Card>
  );
}

function AblaufKarte({ aktion, status, artikel }: { aktion: Aktion; status: AktionStatus; artikel: number }) {
  const aktuell = SCHRITT[status];
  const termin = datum(lieferDatum(aktion));
  return (
    <Card>
      <p className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-ink-muted">
        <CalendarCheck className="size-4" aria-hidden />
        {status === "laufend" ? "Bestellschluss in" : status === "vorbereitung" ? "Start der Aktion" : "Ablauf"}
      </p>
      {status === "laufend" && <Countdown ende={aktion.endDatum} className="mt-3" />}
      {status === "vorbereitung" && <p className="mt-2 text-fliess">Am {datum(aktion.startDatum)} geht es los.</p>}
      {status === "pausiert" && <p className="mt-2 text-fliess">Die Aktion ist gerade pausiert. Wir melden uns, sobald es weitergeht.</p>}
      {status === "storniert" && <p className="mt-2 text-fliess">Die Aktion wurde storniert. Es wird nichts geliefert und nichts berechnet.</p>}
      {(status === "bestellschluss" || status === "eingekauft") && (
        <div className="mt-3 rounded-feld bg-primary-soft p-4" role="status">
          <p className="flex items-center gap-2 text-sm font-semibold text-primary-hover"><Truck className="size-4" aria-hidden /> {aktion.liefertermin ? "Liefertermin" : "Lieferung voraussichtlich"}</p>
          <p className="mt-1 font-display text-3xl font-bold">{aktion.liefertermin ? termin : `bis ${termin}`}</p>
          <p className="mt-1 text-fliess">
            {status === "eingekauft" ? "Die Ware ist eingekauft." : `Bestellschluss war am ${datum(aktion.endDatum)}. Wir kaufen jetzt genau die bestellte Menge ein.`} Wir liefern{" "}
            <strong className="tabular">{zahl(artikel)} Artikel</strong> in einer Lieferung an {aktion.kontakt.name}, pro Person vorsortiert.
          </p>
        </div>
      )}
      {(status === "geliefert" || status === "bezahlt") && (
        <p className="mt-2 text-fliess">
          Geliefert{aktion.liefertermin ? ` am ${termin}` : ""}. Jetzt verteilt ihr die Ware und kassiert bei der Übergabe.
          {status === "bezahlt" ? " Eure Zahlung an uns ist eingegangen – danke!" : " Unsere Rechnung zahlst du bar oder per Überweisung."}
        </p>
      )}
      {status === "abgeschlossen" && <p className="mt-2 text-fliess">Geliefert, verteilt und abgerechnet. Danke fürs Mitmachen!</p>}
      {status !== "storniert" && (
        <ol className="mt-4 space-y-2 border-t border-line pt-4">
          {ABLAUF.map((titel, i) => {
            const fertig = i < aktuell;
            const jetzt = i === aktuell;
            return (
              <li key={titel} className="flex items-center gap-2.5 text-fliess" aria-current={jetzt ? "step" : undefined}>
                <span
                  className={cn(
                    "grid size-6 shrink-0 place-items-center rounded-full text-xs font-bold",
                    fertig ? "bg-money text-white" : jetzt ? "bg-primary text-white" : "bg-sand text-ink-muted",
                  )}
                  aria-hidden
                >
                  {fertig ? <Check className="size-3.5" strokeWidth={3} /> : i + 1}
                </span>
                <span className={cn(jetzt ? "font-semibold" : "text-ink-muted")}>{titel}</span>
                {i === 0 && <span className="tabular ml-auto text-sm text-ink-muted">bis {datum(aktion.endDatum)}</span>}
                {i === 2 && <span className="tabular ml-auto text-sm text-ink-muted">{aktion.liefertermin ? termin : `~${termin}`}</span>}
              </li>
            );
          })}
        </ol>
      )}
    </Card>
  );
}

// Lieferadresse (Paket 11): beim Anlegen freiwillig, bis zum Bestellschluss Pflicht. Ändern selbst, bis eingekauft ist.
function LieferadresseKarte({
  aktion,
  status,
  onSpeichern,
}: {
  aktion: Aktion;
  status: AktionStatus;
  onSpeichern: (adresse: NonNullable<Aktion["lieferadresse"]>) => Promise<string | null>;
}) {
  const [offen, setOffen] = useState(false);
  const aenderbar = status === "vorbereitung" || status === "laufend" || status === "pausiert" || status === "bestellschluss";
  const fehlt = !aktion.lieferadresse;
  return (
    <Card id="lieferadresse" className={cn("scroll-mt-4", fehlt && "border-primary/40 bg-primary-soft/40")}>
      <p className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-ink-muted">
        <MapPin className="size-4" aria-hidden /> Lieferadresse
      </p>
      {aktion.lieferadresse ? (
        <div className="mt-2 text-fliess">
          <p className="font-semibold">{aktion.kontakt.name}</p>
          {adresseZeilen(aktion.lieferadresse).map((z) => <p key={z}>{z}</p>)}
        </div>
      ) : (
        <p className="mt-2 text-fliess">
          <strong>Wohin sollen wir liefern?</strong> Bitte trag die Adresse bis zum Bestellschluss am {datum(aktion.endDatum)} ein – wir liefern alles in
          einer Lieferung an dich.
        </p>
      )}
      {aenderbar ? (
        fehlt || offen ? (
          <LieferadresseFormular
            wert={aktion.lieferadresse}
            onSpeichern={async (a) => {
              const fehler = await onSpeichern(a);
              if (!fehler) setOffen(false);
              return fehler;
            }}
          />
        ) : (
          <button type="button" className="mt-2 text-sm font-semibold text-primary hover:underline" onClick={() => setOffen(true)}>Adresse ändern</button>
        )
      ) : (
        <p className="mt-2 text-sm text-ink-muted">Die Ware ist eingekauft. Hat sich die Adresse geändert? Bitte melde dich bei uns.</p>
      )}
    </Card>
  );
}

// Zuständige Person im Team – erscheint, sobald das Team jemanden zugewiesen hat.
function AnsprechpartnerKarte({ person }: { person: NonNullable<DashboardDaten["ansprechpartner"]> }) {
  return (
    <Card>
      <p className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wider text-ink-muted">
        <UserRound className="size-4" aria-hidden /> Eure Ansprechperson
      </p>
      <p className="mt-2 text-lg font-bold">{person.name}</p>
      <ul className="mt-1 space-y-1 text-fliess">
        {person.telefon && (
          <li className="flex items-center gap-2"><Phone className="size-4 text-ink-muted" aria-hidden /><a className="text-primary hover:underline" href={`tel:${person.telefon}`}>{person.telefon}</a></li>
        )}
        <li className="flex items-center gap-2"><Mail className="size-4 text-ink-muted" aria-hidden /><a className="break-all text-primary hover:underline" href={`mailto:${person.email}`}>{person.email}</a></li>
      </ul>
    </Card>
  );
}
