"use client";

import { ArrowLeft, ArrowRight, Heart, Loader2, MailCheck, ShoppingBag } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Betrag } from "@/components/Betrag";
import { useBotSchutz } from "@/components/BotSchutz";
import { KampagnenHinweis } from "@/components/Kampagnenweg";
import { Fortschritt } from "@/components/Fortschritt";
import { auswahlListe, type Korb, korbAendern, positionenAusKorb, ProduktAuswahl } from "@/components/ProduktAuswahl";
import { Button } from "@/components/ui/button";
import { Feld, Input } from "@/components/ui/form";
import { Fehlerzustand, Ladezustand } from "@/components/ui/zustaende";
import { getProdukt } from "@/data/produkte";
import type { OeffentlicheAktion, SammelBestellAntwort } from "@/data/api";
import { aktionPhase, aktionStatus, bestellWerte, lieferDatum, positionsPreis, restzeit } from "@/lib/berechnungen";
import { BESTAETIGUNG_STUNDEN, BESTELL_BUTTON, PROTOTYP } from "@/lib/brand";
import { apiSenden, useApi } from "@/lib/useApi";
import { cn, datum, euro, euroGanz } from "@/lib/utils";

// Erst nach dem Bestellen gebraucht – eigener, nachgeladener Teil, damit die Bestellseite schneller bedienbar ist
const PersoenlicherLinkBox = dynamic(() => import("@/components/SammelLinkBox").then((m) => m.PersoenlicherLinkBox));

// Code, Schlüssel und Stand kommen vom Server (page.tsx) – ohne Suspense-Grenze steht der Inhalt direkt im HTML
// und ist sofort sichtbar (Ladezeit, Paket 17). start = null: Aktion gibt es nicht.
// Persönlicher Link: /s/CODE?t=<Schlüssel>. Der Server nennt den Namen dazu (gekürzt) und ordnet die Bestellung darüber zu.
// Ohne gültigen Schlüssel kann niemand bestellen – jede Bestellung muss einer Person gehören.
export function SammelLink({ code, schluessel, start }: { code: string; schluessel: string | null; start: OeffentlicheAktion | null }) {
  const abfrage = schluessel ? `?t=${encodeURIComponent(schluessel)}` : "";
  // Regelmäßig nachladen, damit Fortschritt und Kampagnen-Hinweis aktuell bleiben
  const { daten, fehler: ladeFehler, laedt, neuLaden } = useApi<OeffentlicheAktion>(`/api/s/${code}${abfrage}`, {
    intervall: 20_000,
    start,
    startFehler: start ? null : { status: 404, text: "Diese Aktion gibt es nicht." },
  });
  const aktion = daten?.aktion;
  const persoenlich = daten?.persoenlich ?? null;
  const [sendeFehler, setSendeFehler] = useState<string | null>(null);

  const [phase, setPhase] = useState<"auswahl" | "formular" | "sendet" | "fertig" | "fehler">("auswahl");
  const [korb, setKorb] = useState<Korb>({});
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [fehler, setFehler] = useState<{ name?: string; email?: string }>({});
  const [bestaetigt, setBestaetigt] = useState<SammelBestellAntwort["bestellung"] | null>(null);
  const bot = useBotSchutz();
  const kopfRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (phase !== "auswahl") {
      window.scrollTo({ top: 0 });
      kopfRef.current?.focus();
    }
  }, [phase]);

  const positionen = useMemo(() => positionenAusKorb(korb), [korb]);
  const werte = bestellWerte({ positionen });

  if (laedt && !daten) return <div className="mx-auto max-w-2xl px-4 py-8"><Ladezustand zeilen={4} /></div>;
  if (!daten || !aktion) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12">
        {ladeFehler?.status === 404 ? (
          <Fehlerzustand
            titel="Diesen Bestell-Link gibt es nicht"
            text={`Unter „${code}“ läuft keine Aktion. Bitte frag bei der Person nach, die dir den Link geschickt hat.`}
          />
        ) : (
          <Fehlerzustand
            titel="Die Seite konnte nicht geladen werden"
            text={ladeFehler?.text ?? "Bitte später noch einmal versuchen."}
            aktion={<Button variant="secondary" onClick={() => neuLaden()}>Erneut versuchen</Button>}
          />
        )}
      </div>
    );
  }

  const k = daten.kennzahlen;
  const produkte = auswahlListe(undefined, true); // alles, was über den Bestell-Link bestellbar ist
  const tName = persoenlich?.name;
  const r = restzeit(aktion.endDatum);
  // Bestellen geht nur in der Sammelphase (vor dem Start lehnt der Server ab). Pausiert/storniert: eigener Hinweis.
  const phaseJetzt = aktionPhase(aktion);
  const geschlossen = phaseJetzt !== "sammeln" && phaseJetzt !== "vorbereitung";
  const statusJetzt = aktionStatus(aktion);

  const aendern = (id: string, delta: number) => setKorb((k) => korbAendern(k, id, delta));

  const absenden = async () => {
    const f: typeof fehler = {};
    if (name.trim().length < 2) f.name = "Bitte gib deinen Namen an.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) f.email = "Bitte gib eine gültige E-Mail-Adresse an.";
    setFehler(f);
    if (Object.keys(f).length) return;
    setPhase("sendet");
    setSendeFehler(null);
    try {
      // Der Server prüft alles, speichert (unbestätigt), rechnet die Preise selbst und schickt die Bestätigungsmail.
      const { bestellung } = await apiSenden<SammelBestellAntwort>(`/api/s/${aktion.code}/bestellungen`, "POST", {
        teilnehmer: schluessel,
        name: name.trim(),
        email: email.trim(),
        positionen,
        ...bot.felder(),
      });
      setBestaetigt(bestellung);
      setKorb({});
      setPhase("fertig");
      neuLaden();
    } catch (e) {
      setSendeFehler(e instanceof Error ? e.message : "Bestellung nicht gespeichert.");
      setPhase("fehler");
    }
  };

  // ---------- Bestätigung ----------
  if (phase === "fertig" && bestaetigt) {
    const w = bestellWerte(bestaetigt);
    return (
      <div className="mx-auto max-w-2xl px-4 py-8">
        <div className="rounded-card bg-money p-6 text-center text-white sm:p-10">
          <div className="mx-auto grid size-14 place-items-center rounded-full bg-white/20"><MailCheck className="size-8" aria-hidden /></div>
          <h1 ref={kopfRef} tabIndex={-1} className="mt-4 text-3xl font-bold outline-none">Danke, {bestaetigt.besteller.name.split(" ")[0]} – noch ein Klick!</h1>
          <p className="mt-2 text-lg font-semibold">Bitte bestätige deine Bestellung über den Link in deiner E-Mail.</p>
          <p className="mt-2 text-white/85">
            Wir haben dir eine Mail an <strong className="break-all">{bestaetigt.besteller.email}</strong> geschickt. Erst nach dem Klick zählt deine Bestellung –
            dann bringt sie {aktion.gruppenname} <strong className="tabular">{euro(w.gruppenanteil)}</strong> für „{aktion.projekt}“.
          </p>
          <p className="mt-2 text-sm text-white/75">Keine Mail da? Schau im Spam-Ordner nach. Der Link gilt {BESTAETIGUNG_STUNDEN} Stunden, höchstens bis Bestellschluss.</p>
        </div>

        <div className="mt-6 rounded-card border border-line bg-surface p-5">
          <h2 className="text-lg font-bold">Deine Bestellung</h2>
          <ul className="mt-3 space-y-1.5 text-fliess">
            {bestaetigt.positionen.map((p) => {
              const pr = getProdukt(p.produktId)!;
              return (
                <li key={p.produktId} className="flex justify-between gap-3">
                  <span>{p.menge}× {pr.name}</span>
                  <span className="tabular">{euro((positionsPreis(p)?.vk ?? pr.vk) * p.menge)}</span>
                </li>
              );
            })}
          </ul>
          <div className="mt-3 flex justify-between border-t border-line pt-3 font-bold">
            <span>Summe</span><span className="tabular">{euro(w.umsatz)}</span>
          </div>
          <p className="mt-3 text-sm text-ink-muted">
            Bestellschluss ist am {datum(aktion.endDatum)}. Danach liefern wir alle Bestellungen gesammelt an die Gruppe –{" "}
            {bestaetigt.verkauftVon ?? "Die Person, über deren Link du bestellt hast,"} bringt dir deine Ware vorbei (voraussichtlich ab {datum(lieferDatum(aktion))}).{" "}
            Bezahlt wird bar bei der Übergabe.{PROTOTYP && " Prototyp: Es wurde nichts bestellt."}
          </p>
        </div>

        {schluessel && tName && (
          <div className="mt-6">
            <p className="mb-3 font-semibold">Kennst du noch jemanden, der mitmachen würde?</p>
            <PersoenlicherLinkBox aktion={aktion} schluessel={schluessel} name={tName} />
          </div>
        )}

        <Button size="lg" className="mt-6 w-full" onClick={() => { setBestaetigt(null); setPhase("auswahl"); }}>
          <ShoppingBag aria-hidden /> Noch etwas bestellen
        </Button>
      </div>
    );
  }

  return (
    <div className={cn("mx-auto max-w-2xl px-4 pt-6", positionen.length > 0 && phase === "auswahl" ? "pb-32" : "pb-10")}>
      {/* Kopf: Wer sammelt wofür */}
      <section aria-labelledby="sammel-titel" className="rounded-card bg-ink p-5 text-white sm:p-7">
        <p className="text-sm font-semibold text-primary-auf-dunkel">
          <Heart className="mr-1 inline size-4 fill-current align-[-2px]" aria-hidden />
          {phaseJetzt === "pausiert" ? "Gerade pausiert" : phaseJetzt === "storniert" ? "Aktion abgesagt" : geschlossen ? "Bestellschluss ist vorbei" : `Bestellschluss in ${r.tage} ${r.tage === 1 ? "Tag" : "Tagen"} (${datum(aktion.endDatum)})`}
        </p>
        <h1 id="sammel-titel" className="mt-2 text-[1.75rem] font-bold leading-tight sm:text-4xl">
          {aktion.gruppenname} sammelt für {aktion.projekt}
        </h1>
        <div className="mt-5 flex items-end justify-between gap-3">
          <Betrag wert={k.gruppenanteil} className="font-display text-3xl font-extrabold text-money-auf-dunkel" />
          <span className="tabular pb-1 text-sm text-white/70">von {euroGanz(aktion.zielbetrag)}</span>
        </div>
        <Fortschritt anteil={k.fortschritt} label="Fortschritt zum Ziel" className="mt-2 bg-white/15" />
        <p className="mt-2 text-sm text-white/70">{k.bestellungen} Bestellungen bisher · {Math.round(k.fortschritt * 100)} % geschafft</p>
      </section>

      {!geschlossen && <KampagnenHinweis hinweis={daten.kampagne} />}

      {geschlossen ? (
        <div className="mt-6 rounded-card border border-line bg-surface p-6 text-center">
          {phaseJetzt === "pausiert" ? (
            <>
              <p className="text-lg font-semibold">Die Aktion ist gerade pausiert.</p>
              <p className="mt-2 text-ink-muted">Im Moment sind keine Bestellungen möglich. Schau bitte später noch einmal vorbei.</p>
            </>
          ) : phaseJetzt === "storniert" ? (
            <>
              <p className="text-lg font-semibold">Diese Aktion wurde abgesagt.</p>
              <p className="mt-2 text-ink-muted">Es sind keine Bestellungen mehr möglich, und es wird nichts geliefert.</p>
            </>
          ) : (
            <>
              <p className="text-lg font-semibold">Bestellschluss war am {datum(aktion.endDatum)} – danke an alle, die mitgemacht haben!</p>
              <p className="mt-2 text-ink-muted">
                {statusJetzt === "geliefert" || statusJetzt === "bezahlt" || statusJetzt === "abgeschlossen"
                  ? "Die Ware ist geliefert und wird verteilt. Neue Bestellungen sind nicht mehr möglich."
                  : `Die Ware wird jetzt gepackt und gesammelt an die Gruppe geliefert (${aktion.liefertermin ? "am" : "voraussichtlich bis"} ${datum(lieferDatum(aktion))}). Neue Bestellungen sind nicht mehr möglich.`}
              </p>
            </>
          )}
          {/* Paket 13: Teilnehmende sehen über ihren persönlichen Link, was sie wem bringen */}
          {persoenlich && schluessel && (statusJetzt === "geliefert" || statusJetzt === "bezahlt" || statusJetzt === "abgeschlossen") && (
            <Button asChild className="mt-4 mr-2"><Link prefetch={false} href={`/s/${aktion.code}/uebergabe?t=${encodeURIComponent(schluessel)}`}>Meine Übergabeliste</Link></Button>
          )}
          <Button asChild variant="secondary" className="mt-4"><Link prefetch={false} href="/">Zur Startseite</Link></Button>
        </div>
      ) : !persoenlich ? (
        <div className="mt-6 rounded-card border border-line bg-surface p-6 text-center">
          <p className="text-lg font-semibold">Bestellen geht nur über einen persönlichen Bestell-Link.</p>
          <p className="mt-2 text-ink-muted">
            Jede Bestellung zählt für eine Person aus der Gruppe und landet nach Bestellschluss in ihrer Tüte. Bitte nutz den Link,
            den du von deinem Kind, Enkelkind oder Teammitglied bekommen hast.
          </p>
          <Button asChild className="mt-4">
            <Link prefetch={false} href={`/mitmachen/${aktion.code}`}>Ich gehöre zur Gruppe – meinen Link erstellen</Link>
          </Button>
        </div>
      ) : phase === "auswahl" ? (
        <>
          <BestellHinweis gruppenname={aktion.gruppenname} />

          <p className="mt-5 text-fliess leading-relaxed">
            Such dir etwas aus – von jedem Artikel gehen <strong className="text-money">bis zu {euro(Math.max(...produkte.map((p) => p.gruppenanteil)))}</strong> direkt an die Gruppe.
            Nach Bestellschluss liefern wir alles gesammelt an die Gruppe. Versand kostet dich nichts.
            {" "}Deine Bestellung zählt für <strong>{tName}</strong>{tName?.endsWith(".") ? "" : "."}
          </p>

          <ProduktAuswahl korb={korb} onAendern={aendern} />

          {positionen.length === 0 && (
            <p className="mt-5 rounded-feld bg-sand/70 p-4 text-center text-sm text-ink-muted">
              Dein Warenkorb ist noch leer. Tippe auf <strong>+</strong>, um etwas auszuwählen.
            </p>
          )}

          {/* Warenkorb, unten angeheftet */}
          {positionen.length > 0 && (
            <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-8px_24px_rgba(0,0,0,0.08)] backdrop-blur">
              <div className="mx-auto flex max-w-2xl items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 text-sm text-ink-muted">
                    <ShoppingBag className="size-4" aria-hidden /> {werte.artikel} Artikel · <span className="tabular">{euro(werte.umsatz)}</span>
                  </p>
                  <p className="tabular text-xl font-extrabold text-money sm:text-2xl">{euro(werte.gruppenanteil)} für die Gruppe</p>
                </div>
                <Button size="lg" onClick={() => setPhase("formular")}>
                  Weiter <ArrowRight />
                </Button>
              </div>
            </div>
          )}
        </>
      ) : (
        // ---------- Formular ----------
        <form
          noValidate
          className="mt-6"
          onSubmit={(e) => { e.preventDefault(); absenden(); }}
        >
          {bot.feld}
          <Button type="button" variant="secondary" size="lg" className="w-full" onClick={() => setPhase("auswahl")}>
            <ArrowLeft aria-hidden /> Zurück – weitere Artikel auswählen
          </Button>
          <h2 ref={kopfRef} tabIndex={-1} className="mt-3 text-2xl font-bold outline-none">Fast geschafft</h2>

          <div className="mt-4 rounded-card border border-line bg-surface p-4">
            <ul className="space-y-1.5 text-fliess">
              {positionen.map((p) => {
                const pr = getProdukt(p.produktId)!;
                return (
                  <li key={p.produktId} className="flex justify-between gap-3">
                    <span>{p.menge}× {pr.name}</span><span className="tabular">{euro(pr.vk * p.menge)}</span>
                  </li>
                );
              })}
            </ul>
            <div className="mt-3 flex justify-between border-t border-line pt-3 font-bold">
              <span>Summe</span><span className="tabular">{euro(werte.umsatz)}</span>
            </div>
            <p className="mt-2 flex items-baseline justify-between rounded-feld bg-money-soft px-3 py-2 font-bold text-money">
              <span>Davon für die Gruppe</span><span className="tabular text-2xl font-extrabold">{euro(werte.gruppenanteil)}</span>
            </p>
            <p className="mt-3 text-sm text-ink-muted">{tName} bringt dir die Ware nach Bestellschluss vorbei.</p>
          </div>

          <div className="mt-6 space-y-4">
            <Feld id="b-name" label="Dein Name" fehler={fehler.name}>
              <Input value={name} onChange={(e) => { setName(e.target.value); setFehler((f) => ({ ...f, name: undefined })); }} autoComplete="name" />
            </Feld>
            <Feld id="b-mail" label="Deine E-Mail" hinweis="Nur für die Bestellbestätigung." fehler={fehler.email}>
              <Input type="email" inputMode="email" value={email} onChange={(e) => { setEmail(e.target.value); setFehler((f) => ({ ...f, email: undefined })); }} autoComplete="email" />
            </Feld>
          </div>

          {phase === "fehler" && (
            <Fehlerzustand className="mt-5" titel="Bestellung nicht gespeichert" text={`${sendeFehler ?? ""} Deine Auswahl ist noch da.`} />
          )}

          <BestellHinweis gruppenname={aktion.gruppenname} className="mt-6" />
          {PROTOTYP && <p className="mt-3 text-sm text-ink-muted"><strong>Prototyp:</strong> Das ist keine echte Bestellung.</p>}

          <Button type="submit" size="lg" className="mt-4 w-full" disabled={phase === "sendet"} aria-describedby="bestell-rechtliches">
            {phase === "sendet" ? <><Loader2 className="animate-spin" /> Wird gespeichert …</> : <>{BESTELL_BUTTON} · {euro(werte.umsatz)}</>}
          </Button>
          <Button type="button" variant="secondary" className="mt-3 w-full" onClick={() => setPhase("auswahl")} disabled={phase === "sendet"}>
            <ArrowLeft aria-hidden /> Noch etwas dazunehmen
          </Button>
          <p id="bestell-rechtliches" className="mt-2 text-center text-sm text-ink-muted">
            Bitte lies vorher die{" "}
            <Link prefetch={false} href="/hinweise-bestellende" target="_blank" className="font-semibold text-primary hover:underline">Hinweise für Bestellende</Link> und die{" "}
            <Link prefetch={false} href="/datenschutz" target="_blank" className="font-semibold text-primary hover:underline">Datenschutzerklärung</Link>.
          </p>
        </form>
      )}
    </div>
  );
}

// Gut sichtbar vor Auswahl und Absenden: bei wem bestellt wird, wie bezahlt und übergeben wird.
function BestellHinweis({ gruppenname, className }: { gruppenname: string; className?: string }) {
  return (
    <p className={cn("mt-6 rounded-feld border-2 border-primary/30 bg-primary-soft p-4 text-fliess leading-relaxed", className)}>
      Du bestellst bei <strong>{gruppenname}</strong>. Bezahlt wird bei der Übergabe, nicht online. Die Ware bringt dir jemand aus der Gruppe.
    </p>
  );
}
