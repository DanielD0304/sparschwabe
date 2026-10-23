"use client";

import { ArrowLeft, ArrowRight, Check, Loader2 } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Betrag } from "@/components/Betrag";
import { useBotSchutz } from "@/components/BotSchutz";
import { Button } from "@/components/ui/button";
import { Feld, Input } from "@/components/ui/form";
import { Card, Container, Eyebrow } from "@/components/ui/misc";
import { Checkbox } from "@/components/ui/slider";
import { Fehlerzustand } from "@/components/ui/zustaende";
import { KATALOG } from "@/data/produkte";
import { AKTION_TYP_LABEL, type AktionTyp } from "@/data/types";
import { rechne } from "@/lib/berechnungen";
import { codeNormalisieren, EMPFEHLUNG_CODE, empfehlungGilt } from "@/lib/empfehlung";
import { AKTION_DAUER_TAGE } from "@/lib/brand";
import { adresseZeilen, lieferadressePruefen } from "@/lib/lieferadresse";
import { empfaengerZeilen, rechnungsempfaengerPruefen } from "@/lib/rechnungsempfaenger";
import { cn, datum, euro, euroGanz, zahl } from "@/lib/utils";
import { PROTOTYP } from "@/lib/brand";
import { ablage, apiSenden } from "@/lib/useApi";

const SCHRITTE = ["Gruppe", "Ziel", "Kontakt", "Prüfen"] as const;
const ALLE_PRODUKTE = KATALOG.map((p) => p.id); // alle Produkte sind immer bestellbar
const PROGNOSE_VERKAEUFE = 8;

type Entwurf = {
  gruppenname: string;
  typ: AktionTyp | "";
  plz: string;
  teilnehmerAnzahl: string;
  projekt: string;
  zielbetrag: string;
  startDatum: string; // yyyy-mm-dd
  kontaktName: string;
  kontaktEmail: string;
  kontaktTelefon: string;
  // Lieferadresse (Paket 11): hier freiwillig, sonst bis zum Bestellschluss im Dashboard
  lieferStrasse: string;
  lieferZusatz: string;
  lieferPlz: string;
  lieferOrt: string;
  // Rechnungsempfänger (Paket 12): nur, wenn die Rechnung nicht an Gruppe, Kontaktperson und Lieferadresse gehen soll
  rechnungAbweichend: boolean;
  rechnungName: string;
  rechnungPerson: string;
  rechnungStrasse: string;
  rechnungZusatz: string;
  rechnungPlz: string;
  rechnungOrt: string;
  // Pflichtbestätigungen (Schritt „Prüfen“); Schulleitung nur bei Schulklasse und Abschlussjahrgang
  volljaehrig: boolean;
  schulleitung: boolean;
  // Empfehlungsprogramm: aus dem Link (?empfehlung=…) vorbelegt oder von Hand eingetippt; nur für Abschlussjahrgänge
  empfehlungscode: string;
};

type Fehler = Partial<Record<keyof Entwurf, string>>;

const brauchtSchulleitung = (typ: Entwurf["typ"]) => typ === "schulklasse" || typ === "abschlussjahrgang";

const lieferadresse = (e: Entwurf) => lieferadressePruefen({ strasse: e.lieferStrasse, zusatz: e.lieferZusatz, plz: e.lieferPlz, ort: e.lieferOrt });
const rechnungsempfaenger = (e: Entwurf) =>
  e.rechnungAbweichend
    ? rechnungsempfaengerPruefen({
        name: e.rechnungName,
        ansprechperson: e.rechnungPerson,
        adresse: { strasse: e.rechnungStrasse, zusatz: e.rechnungZusatz, plz: e.rechnungPlz, ort: e.rechnungOrt },
      })
    : { empfaenger: null, fehler: null };

const heuteIso = () => {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
};

function pruefe(schritt: number, e: Entwurf): Fehler {
  const f: Fehler = {};
  if (schritt === 0) {
    if (e.gruppenname.trim().length < 3) f.gruppenname = "Bitte gebt euren Gruppennamen an (mind. 3 Zeichen).";
    if (!e.typ) f.typ = "Bitte wählt aus, was für eine Gruppe ihr seid.";
    if (!/^\d{5}$/.test(e.plz)) f.plz = "Die Postleitzahl hat fünf Ziffern.";
    const n = Number(e.teilnehmerAnzahl);
    if (!Number.isInteger(n) || n < 3 || n > 250) f.teilnehmerAnzahl = "Bitte eine Zahl zwischen 3 und 250.";
    if (empfehlungGilt(e.typ) && e.empfehlungscode.trim() && !EMPFEHLUNG_CODE.test(codeNormalisieren(e.empfehlungscode))) {
      f.empfehlungscode = "Ein Empfehlungscode sieht so aus: E-K7M2QX. Ohne Code einfach leer lassen.";
    }
  }
  if (schritt === 1) {
    if (e.projekt.trim().length < 3) f.projekt = "Wofür sammelt ihr? Ein paar Worte reichen.";
    const z = Number(e.zielbetrag);
    if (!Number.isFinite(z) || z < 100 || z > 100000) f.zielbetrag = "Bitte einen Betrag zwischen 100 € und 100.000 €.";
    if (!e.startDatum) f.startDatum = "Bitte wählt einen Starttermin.";
    else if (e.startDatum < heuteIso()) f.startDatum = "Der Start kann nicht in der Vergangenheit liegen.";
  }
  if (schritt === 2) {
    if (e.kontaktName.trim().length < 2) f.kontaktName = "Bitte gebt einen Namen an.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.kontaktEmail)) f.kontaktEmail = "Diese E-Mail-Adresse sieht nicht vollständig aus.";
    if (e.kontaktTelefon.replace(/\D/g, "").length < 6) f.kontaktTelefon = "Bitte eine Telefonnummer, unter der wir euch erreichen.";
    const adresse = lieferadresse(e);
    if (adresse.fehler) f.lieferStrasse = adresse.fehler;
    const rechnung = rechnungsempfaenger(e);
    if (rechnung.fehler) f.rechnungName = rechnung.fehler;
    else if (e.rechnungAbweichend && !rechnung.empfaenger) f.rechnungName = "Bitte Name und Anschrift für die Rechnung angeben – oder das Häkchen entfernen.";
  }
  if (schritt === 3) {
    if (!e.volljaehrig) f.volljaehrig = "Bitte bestätige das, sonst können wir die Aktion nicht anlegen.";
    if (brauchtSchulleitung(e.typ) && !e.schulleitung) f.schulleitung = "Bitte bestätige das, sonst können wir die Aktion nicht anlegen.";
  }
  return f;
}

export function AktionStartenFlow() {
  const router = useRouter();
  const suche = useSearchParams();
  const [serverFehler, setServerFehler] = useState<string | null>(null);

  const [schritt, setSchritt] = useState(0);
  const [fehler, setFehler] = useState<Fehler>({});
  const [status, setStatus] = useState<"offen" | "speichert" | "fehler">("offen");
  const [e, setE] = useState<Entwurf>({
    gruppenname: "",
    typ: "",
    plz: "",
    teilnehmerAnzahl: "",
    projekt: "",
    zielbetrag: "",
    startDatum: "",
    kontaktName: "",
    kontaktEmail: "",
    kontaktTelefon: "",
    lieferStrasse: "",
    lieferZusatz: "",
    lieferPlz: "",
    lieferOrt: "",
    rechnungAbweichend: false,
    rechnungName: "",
    rechnungPerson: "",
    rechnungStrasse: "",
    rechnungZusatz: "",
    rechnungPlz: "",
    rechnungOrt: "",
    volljaehrig: false,
    schulleitung: false,
    empfehlungscode: codeNormalisieren(suche.get("empfehlung") ?? "").slice(0, 20),
  });
  const kopfRef = useRef<HTMLHeadingElement>(null);
  const bot = useBotSchutz();

  useEffect(() => {
    if (!e.startDatum) setE((x) => ({ ...x, startDatum: heuteIso() }));
  }, [e.startDatum]);

  // Fokus beim Schrittwechsel auf die Überschrift – hilft Tastatur- und Screenreader-Nutzung.
  const ersterRender = useRef(true);
  useEffect(() => {
    if (ersterRender.current) {
      ersterRender.current = false;
      return;
    }
    kopfRef.current?.focus();
  }, [schritt]);

  const set = <K extends keyof Entwurf>(k: K, v: Entwurf[K]) => {
    setE((x) => ({ ...x, [k]: v }));
    if (fehler[k]) setFehler((f) => ({ ...f, [k]: undefined }));
  };

  const weiter = () => {
    const f = pruefe(schritt, e);
    setFehler(f);
    if (Object.keys(f).length === 0) setSchritt((s) => Math.min(s + 1, SCHRITTE.length - 1));
  };

  const absenden = async () => {
    for (let i = 0; i < SCHRITTE.length; i++) {
      const f = pruefe(i, e);
      if (Object.keys(f).length) {
        setFehler(f);
        setSchritt(i);
        return;
      }
    }
    setStatus("speichert");
    setServerFehler(null);
    try {
      const [j, m, t] = e.startDatum.split("-").map(Number);
      const start = new Date(j, m - 1, t, 8, 0, 0);
      const { code, token } = await apiSenden<{ code: string; token: string }>("/api/aktionen", "POST", {
        gruppenname: e.gruppenname.trim(),
        typ: e.typ as AktionTyp,
        plz: e.plz,
        teilnehmerGeplant: Number(e.teilnehmerAnzahl),
        projekt: e.projekt.trim(),
        zielbetrag: Number(e.zielbetrag),
        startDatum: start.toISOString(),
        kontakt: { name: e.kontaktName.trim(), email: e.kontaktEmail.trim(), telefon: e.kontaktTelefon.trim() },
        lieferadresse: lieferadresse(e).adresse,
        rechnungsempfaenger: rechnungsempfaenger(e).empfaenger,
        volljaehrig: e.volljaehrig,
        schulleitung: brauchtSchulleitung(e.typ) && e.schulleitung,
        empfehlungscode: empfehlungGilt(e.typ) ? codeNormalisieren(e.empfehlungscode) : "",
        ...bot.felder(),
      });
      // Verwaltungslink auf diesem Gerät merken – zusätzlich kommt er per E-Mail
      ablage.schreiben(`sparschwabe:verwaltung:${code}`, token);
      router.push(`/aktion/${code}?k=${encodeURIComponent(token)}&neu=1`);
    } catch (err) {
      setServerFehler(err instanceof Error ? err.message : "Speichern hat nicht geklappt.");
      setStatus("fehler");
    }
  };

  const teilnehmer = Number(e.teilnehmerAnzahl) || 0;
  const prognose = rechne({ gruppengroesse: teilnehmer, verkaeufeProPerson: PROGNOSE_VERKAEUFE, produktIds: ALLE_PRODUKTE });
  const ziel = Number(e.zielbetrag) || 0;
  const noetigProPerson =
    teilnehmer > 0 && prognose.durchschnittAnteil > 0 ? Math.ceil(ziel / teilnehmer / prognose.durchschnittAnteil) : 0;

  return (
    <Container className="max-w-3xl py-8 sm:py-12">
      <Eyebrow>Aktion starten</Eyebrow>
      <p className="mt-1 text-ink-muted">Dauert etwa fünf Minuten. Kostenlos und unverbindlich.</p>

      {/* Fortschrittsanzeige */}
      <nav aria-label="Fortschritt" className="mt-6">
        <p className="mb-2 text-sm font-semibold sm:hidden">
          Schritt {schritt + 1} von {SCHRITTE.length}: {SCHRITTE[schritt]}
        </p>
        <ol className="flex gap-1.5 sm:gap-2">
          {SCHRITTE.map((s, i) => (
            <li key={s} className="flex-1" aria-current={i === schritt ? "step" : undefined}>
              <div className={cn("h-1.5 rounded-full transition-colors", i <= schritt ? "bg-primary" : "bg-sand-dark")} />
              <span className={cn("mt-2 hidden text-sm sm:flex sm:items-center sm:gap-1", i === schritt ? "font-bold text-ink" : "text-ink-muted")}>
                {i < schritt && <Check className="size-3.5 text-money" aria-hidden />}
                {i + 1}. {s}
                {i < schritt && <span className="sr-only"> (erledigt)</span>}
              </span>
            </li>
          ))}
        </ol>
      </nav>

      <Card className="mt-8 p-5 sm:p-8">
        <form
          noValidate
          onSubmit={(ev) => {
            ev.preventDefault();
            if (schritt < SCHRITTE.length - 1) weiter();
            else absenden();
          }}
        >
          {bot.feld}
          {schritt === 0 && (
            <fieldset className="space-y-5">
              <legend>
                <h1 ref={kopfRef} tabIndex={-1} className="text-3xl font-bold outline-none">Wer seid ihr?</h1>
              </legend>
              <Feld id="gruppenname" label="Name eurer Gruppe" hinweis="So erscheint ihr auf den Bestell-Links, z. B. „TSV Musterstadt – E-Jugend“." fehler={fehler.gruppenname}>
                <Input value={e.gruppenname} onChange={(x) => set("gruppenname", x.target.value)} autoComplete="organization" />
              </Feld>
              <div role="radiogroup" aria-labelledby="typ-label" aria-describedby={fehler.typ ? "typ-fehler" : undefined}>
                <p id="typ-label" className="text-fliess font-semibold">Ihr seid ein …</p>
                <div className="mt-2 grid gap-2 sm:grid-cols-3">
                  {(Object.keys(AKTION_TYP_LABEL) as AktionTyp[]).map((t) => (
                    <label
                      key={t}
                      className={cn(
                        "flex cursor-pointer items-center gap-3 rounded-feld border px-4 py-3 font-medium transition-colors has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-primary",
                        e.typ === t ? "border-primary bg-primary-soft" : "border-line hover:bg-sand/60",
                      )}
                    >
                      <input type="radio" name="typ" value={t} checked={e.typ === t} onChange={() => set("typ", t)} className="size-4 accent-[var(--color-primary)]" />
                      {AKTION_TYP_LABEL[t]}
                    </label>
                  ))}
                </div>
                {fehler.typ && <p id="typ-fehler" role="alert" className="mt-1.5 text-sm font-medium text-danger">{fehler.typ}</p>}
              </div>
              {empfehlungGilt(e.typ) ? (
                <Feld id="empfehlung" label="Empfehlungscode" optional hinweis="Hat euch jemand von uns erzählt? Dann tragt hier den Code ein, z. B. E-K7M2QX." fehler={fehler.empfehlungscode}>
                  <Input value={e.empfehlungscode} onChange={(x) => set("empfehlungscode", x.target.value.toUpperCase())} maxLength={20} autoComplete="off" spellCheck={false} />
                </Feld>
              ) : (
                e.typ && e.empfehlungscode && (
                  <p className="text-sm text-ink-muted">Hinweis: Empfehlungscodes gelten nur für Abschlussjahrgänge. Für euch wird der Code nicht verwendet.</p>
                )
              )}
              <div className="grid gap-5 sm:grid-cols-2">
                <Feld id="plz" label="Postleitzahl" fehler={fehler.plz}>
                  <Input inputMode="numeric" maxLength={5} value={e.plz} onChange={(x) => set("plz", x.target.value.replace(/\D/g, ""))} autoComplete="postal-code" />
                </Feld>
                <Feld id="teilnehmer" label="Wie viele machen ungefähr mit?" hinweis="Für die Hochrechnung. Namen tragen sich später alle selbst ein." fehler={fehler.teilnehmerAnzahl}>
                  <Input type="number" inputMode="numeric" min={3} max={250} value={e.teilnehmerAnzahl} onChange={(x) => set("teilnehmerAnzahl", x.target.value)} />
                </Feld>
              </div>
            </fieldset>
          )}

          {schritt === 1 && (
            <fieldset className="space-y-5">
              <legend>
                <h1 ref={kopfRef} tabIndex={-1} className="text-3xl font-bold outline-none">Wofür sammelt ihr?</h1>
              </legend>
              <Feld id="projekt" label="Euer Projekt" hinweis="z. B. „Neue Trikots“, „Klassenfahrt nach Berlin“, „Abiball 2027“" fehler={fehler.projekt}>
                <Input value={e.projekt} onChange={(x) => set("projekt", x.target.value)} />
              </Feld>
              <div className="grid gap-5 sm:grid-cols-2">
                <Feld id="ziel" label="Zielbetrag in €" fehler={fehler.zielbetrag}>
                  <Input type="number" inputMode="numeric" min={100} step={50} value={e.zielbetrag} onChange={(x) => set("zielbetrag", x.target.value)} />
                </Feld>
                <Feld id="start" label="Wunsch-Start" hinweis={e.startDatum ? `Verkauf bis ${datum(new Date(new Date(e.startDatum).getTime() + AKTION_DAUER_TAGE * 86_400_000).toISOString())} (3 Wochen)` : undefined} fehler={fehler.startDatum}>
                  <Input type="date" min={heuteIso()} value={e.startDatum} onChange={(x) => set("startDatum", x.target.value)} />
                </Feld>
              </div>
              {/* Live-Hochrechnung */}
              <div className="mt-6 rounded-card bg-ink p-5 text-white" aria-live="polite">
                <p className="text-sm font-semibold text-white/70">So viel ist drin – mit unserem ganzen Sortiment</p>
                {teilnehmer === 0 ? (
                  <p className="mt-2">Tragt im ersten Schritt eure Gruppengröße ein, dann rechnen wir hoch.</p>
                ) : (
                  <>
                    <Betrag wert={prognose.erloes} className="mt-1 block font-display text-4xl font-extrabold text-money-auf-dunkel" />
                    <p className="tabular mt-2 text-fliess text-white/80">
                      {teilnehmer} Leute × {PROGNOSE_VERKAEUFE} Verkäufe × Ø {euro(prognose.durchschnittAnteil)}
                    </p>
                    {ziel > 0 && (
                      <p className="mt-3 border-t border-white/15 pt-3 text-fliess">
                        {prognose.erloes >= ziel ? (
                          <>Damit erreicht ihr euer Ziel von {euroGanz(ziel)}. 🎉</>
                        ) : (
                          <>Für euer Ziel von {euroGanz(ziel)} braucht jede:r etwa <strong>{zahl(noetigProPerson)} Verkäufe</strong>.</>
                        )}
                      </p>
                    )}
                  </>
                )}
              </div>
            </fieldset>
          )}

          {schritt === 2 && (
            <fieldset className="space-y-5">
              <legend>
                <h1 ref={kopfRef} tabIndex={-1} className="text-3xl font-bold outline-none">Wer ist Ansprechperson?</h1>
              </legend>
              <p className="text-ink-muted">Eine volljährige Person, die die Lieferung annimmt und abrechnet.</p>
              <Feld id="kname" label="Vor- und Nachname" fehler={fehler.kontaktName}>
                <Input value={e.kontaktName} onChange={(x) => set("kontaktName", x.target.value)} autoComplete="name" />
              </Feld>
              <div className="grid gap-5 sm:grid-cols-2">
                <Feld id="kmail" label="E-Mail" fehler={fehler.kontaktEmail}>
                  <Input type="email" value={e.kontaktEmail} onChange={(x) => set("kontaktEmail", x.target.value)} autoComplete="email" />
                </Feld>
                <Feld id="ktel" label="Telefon" fehler={fehler.kontaktTelefon}>
                  <Input type="tel" value={e.kontaktTelefon} onChange={(x) => set("kontaktTelefon", x.target.value)} autoComplete="tel" />
                </Feld>
              </div>
              <fieldset className="space-y-4 rounded-feld border border-line p-4">
                <legend className="px-1 font-semibold">Lieferadresse <span className="font-normal text-ink-muted">(optional)</span></legend>
                <p className="-mt-1 text-sm text-ink-muted">
                  Wohin wir nach dem Bestellschluss liefern. Du kannst sie auch später im Dashboard eintragen – spätestens bis zum Bestellschluss.
                </p>
                <Feld id="lstrasse" label="Straße und Hausnummer" fehler={fehler.lieferStrasse}>
                  <Input value={e.lieferStrasse} onChange={(x) => set("lieferStrasse", x.target.value)} autoComplete="shipping street-address" maxLength={120} />
                </Feld>
                <Feld id="lzusatz" label="Adresszusatz" optional hinweis="z. B. „c/o Vereinsheim“">
                  <Input value={e.lieferZusatz} onChange={(x) => set("lieferZusatz", x.target.value)} maxLength={120} />
                </Feld>
                <div className="grid gap-4 sm:grid-cols-[8rem_1fr]">
                  <Feld id="lplz" label="PLZ">
                    <Input value={e.lieferPlz} onChange={(x) => set("lieferPlz", x.target.value.replace(/\D/g, "").slice(0, 5))} inputMode="numeric" autoComplete="shipping postal-code" />
                  </Feld>
                  <Feld id="lort" label="Ort">
                    <Input value={e.lieferOrt} onChange={(x) => set("lieferOrt", x.target.value)} autoComplete="shipping address-level2" maxLength={80} />
                  </Feld>
                </div>
              </fieldset>
              <div className="space-y-4">
                <Bestaetigung
                  id="rechnung-abweichend"
                  checked={e.rechnungAbweichend}
                  onChange={(v) => set("rechnungAbweichend", v)}
                  text="Unsere Rechnung soll an jemand anderen gehen, z. B. an den Verein oder die Kasse (optional)."
                />
                {e.rechnungAbweichend && (
                  <fieldset className="space-y-4 rounded-feld border border-line p-4">
                    <legend className="px-1 font-semibold">Rechnung an</legend>
                    <p className="-mt-1 text-sm text-ink-muted">Ohne Angabe geht die Rechnung an eure Gruppe, z. Hd. der Kontaktperson, an die Lieferadresse.</p>
                    <Feld id="rname" label="Gruppe bzw. Verein" fehler={fehler.rechnungName}>
                      <Input value={e.rechnungName} onChange={(x) => set("rechnungName", x.target.value)} autoComplete="organization" maxLength={160} />
                    </Feld>
                    <Feld id="rperson" label="Ansprechperson" optional hinweis="z. B. Kassenwart:in">
                      <Input value={e.rechnungPerson} onChange={(x) => set("rechnungPerson", x.target.value)} maxLength={120} />
                    </Feld>
                    <Feld id="rstrasse" label="Straße und Hausnummer">
                      <Input value={e.rechnungStrasse} onChange={(x) => set("rechnungStrasse", x.target.value)} autoComplete="billing street-address" maxLength={120} />
                    </Feld>
                    <Feld id="rzusatz" label="Adresszusatz" optional>
                      <Input value={e.rechnungZusatz} onChange={(x) => set("rechnungZusatz", x.target.value)} maxLength={120} />
                    </Feld>
                    <div className="grid gap-4 sm:grid-cols-[8rem_1fr]">
                      <Feld id="rplz" label="PLZ">
                        <Input value={e.rechnungPlz} onChange={(x) => set("rechnungPlz", x.target.value.replace(/\D/g, "").slice(0, 5))} inputMode="numeric" autoComplete="billing postal-code" />
                      </Feld>
                      <Feld id="rort" label="Ort">
                        <Input value={e.rechnungOrt} onChange={(x) => set("rechnungOrt", x.target.value)} autoComplete="billing address-level2" maxLength={80} />
                      </Feld>
                    </div>
                  </fieldset>
                )}
              </div>
            </fieldset>
          )}

          {schritt === 3 && (
            <div>
              <h1 ref={kopfRef} tabIndex={-1} className="text-3xl font-bold outline-none">Alles richtig?</h1>
              <dl className="mt-5 divide-y divide-line rounded-feld border border-line">
                {[
                  ["Gruppe", `${e.gruppenname} (${e.typ ? AKTION_TYP_LABEL[e.typ] : ""}), PLZ ${e.plz}`, 0],
                  ["Teilnehmende", `ca. ${e.teilnehmerAnzahl} Personen (tragen sich selbst ein)`, 0],
                  ...(empfehlungGilt(e.typ) && e.empfehlungscode.trim() ? [["Empfohlen mit", codeNormalisieren(e.empfehlungscode), 0]] : []),
                  ["Projekt", e.projekt, 1],
                  ["Ziel", euroGanz(Number(e.zielbetrag)), 1],
                  ["Start", e.startDatum ? datum(new Date(e.startDatum).toISOString()) + " · 3 Wochen" : "", 1],
                  ["Produkte", `Alle ${KATALOG.length} Produkte – eure Unterstützer:innen wählen selbst`, -1],
                  ["Kontakt", `${e.kontaktName} · ${e.kontaktEmail} · ${e.kontaktTelefon}`, 2],
                  ["Lieferadresse", lieferadresse(e).adresse ? adresseZeilen(lieferadresse(e).adresse!).join(", ") : "trägst du später im Dashboard ein", 2],
                  ...(rechnungsempfaenger(e).empfaenger ? [["Rechnung an", empfaengerZeilen(rechnungsempfaenger(e).empfaenger!).join(", "), 2]] : []),
                ].map(([k, v, s]) => (
                  <div key={k as string} className="flex flex-col gap-1 p-4 sm:flex-row sm:gap-4">
                    <dt className="w-32 shrink-0 text-sm font-semibold text-ink-muted">{k}</dt>
                    <dd className="flex-1 break-words">{v}</dd>
                    {(s as number) >= 0 && (
                      <dd>
                        <button type="button" className="text-sm font-semibold text-primary hover:underline" onClick={() => setSchritt(s as number)}>
                          Ändern<span className="sr-only">: {k}</span>
                        </button>
                      </dd>
                    )}
                  </div>
                ))}
              </dl>
              <div className="mt-5 rounded-feld bg-money-soft p-4">
                <p className="text-sm font-semibold text-money">Hochrechnung bei {PROGNOSE_VERKAEUFE} Verkäufen pro Person</p>
                <p className="tabular font-display text-3xl font-extrabold text-money">{euro(prognose.erloes)}</p>
              </div>
              <fieldset className="mt-6 space-y-3">
                <legend className="text-fliess font-semibold">Bitte bestätigen</legend>
                <Bestaetigung
                  id="b-volljaehrig"
                  checked={e.volljaehrig}
                  onChange={(v) => set("volljaehrig", v)}
                  fehler={fehler.volljaehrig}
                  text="Ich bin volljährig und Kontaktperson dieser Aktion."
                />
                {brauchtSchulleitung(e.typ) && (
                  <Bestaetigung
                    id="b-schulleitung"
                    checked={e.schulleitung}
                    onChange={(v) => set("schulleitung", v)}
                    fehler={fehler.schulleitung}
                    text="Die Schulleitung ist informiert und einverstanden."
                  />
                )}
              </fieldset>
              {status === "fehler" && (
                <Fehlerzustand
                  className="mt-5"
                  titel="Speichern hat nicht geklappt"
                  text={serverFehler ?? "Bitte noch einmal versuchen."}
                />
              )}
              <p className="mt-5 text-sm text-ink-muted">
                Für eure Aktion gelten die{" "}
                <Link href="/nutzungsbedingungen" target="_blank" className="font-semibold text-primary hover:underline">Nutzungsbedingungen für Gruppen</Link>. Wie wir mit
                euren Daten umgehen, steht in der{" "}
                <Link href="/datenschutz" target="_blank" className="font-semibold text-primary hover:underline">Datenschutzerklärung</Link>.
              </p>
              <p className="mt-3 text-sm text-ink-muted">
                Nach dem Anlegen bekommt {e.kontaktEmail || "die Kontaktperson"} eine E-Mail mit dem Verwaltungslink (Dashboard) und dem
                Mitmachen-Link für alle Teilnehmenden.{PROTOTYP && " Prototyp: Es wird nichts bestellt."}
              </p>
            </div>
          )}

          <div className="mt-8 flex flex-col-reverse gap-3 border-t border-line pt-6 sm:flex-row sm:justify-between">
            {schritt > 0 ? (
              <Button type="button" variant="ghost" onClick={() => { setFehler({}); setSchritt((s) => s - 1); }}>
                <ArrowLeft /> Zurück
              </Button>
            ) : (
              <span />
            )}
            {schritt < SCHRITTE.length - 1 ? (
              <Button type="submit" size="lg">
                Weiter <ArrowRight />
              </Button>
            ) : (
              <Button type="submit" size="lg" disabled={status === "speichert"}>
                {status === "speichert" ? (
                  <><Loader2 className="animate-spin" /> Aktion wird angelegt …</>
                ) : (
                  <>Aktion anlegen <Check /></>
                )}
              </Button>
            )}
          </div>
        </form>
      </Card>
    </Container>
  );
}

function Bestaetigung({ id, checked, onChange, fehler, text }: { id: string; checked: boolean; onChange: (v: boolean) => void; fehler?: string; text: string }) {
  return (
    <div>
      <div className="flex items-start gap-3">
        <Checkbox
          id={id}
          checked={checked}
          onCheckedChange={(v) => onChange(v === true)}
          aria-invalid={fehler ? true : undefined}
          aria-describedby={fehler ? `${id}-fehler` : undefined}
          className="mt-0.5"
        />
        <label htmlFor={id} className="cursor-pointer text-fliess leading-snug">{text}</label>
      </div>
      {fehler && <p id={`${id}-fehler`} role="alert" className="mt-1.5 pl-8 text-sm font-medium text-danger">{fehler}</p>}
    </div>
  );
}
