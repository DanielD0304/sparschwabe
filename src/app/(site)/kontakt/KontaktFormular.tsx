"use client";

import { Check, Loader2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useBotSchutz } from "@/components/BotSchutz";
import { Button } from "@/components/ui/button";
import { Feld, Input, Select, Textarea } from "@/components/ui/form";
import { Card, Container, Seitenkopf } from "@/components/ui/misc";
import { Fehlerzustand } from "@/components/ui/zustaende";
import { RUECKRUF_ZEITEN, type RueckrufZeit } from "@/lib/anfragen";
import { lieferadressePruefen } from "@/lib/lieferadresse";
import { apiSenden } from "@/lib/useApi";
import { cn } from "@/lib/utils";

// Drei Wege, uns zu erreichen (WE-06): Nachricht, Rückruf, Musterpaket. Alles landet als Anfrage im internen Bereich.
export type KontaktArt = "kontakt" | "rueckruf" | "musterpaket";
const ARTEN: { art: KontaktArt; titel: string; text: string }[] = [
  { art: "kontakt", titel: "Nachricht schreiben", text: "Fragen zu Ablauf, Produkten oder Abrechnung" },
  { art: "rueckruf", titel: "Rückruf vereinbaren", text: "Wir rufen dich an – kurz und unverbindlich" },
  { art: "musterpaket", titel: "Musterpaket anfordern", text: "Produkte vorher anschauen, z. B. für den Elternabend – zum Preis ohne Gruppenanteil" },
];

type Felder = {
  name: string;
  email: string;
  gruppe: string;
  nachricht: string;
  telefon: string;
  zeit: RueckrufZeit;
  teilnehmer: string;
  strasse: string;
  zusatz: string;
  plz: string;
  ort: string;
};
type Fehler = Partial<Record<keyof Felder, string>>;
const LEER: Felder = { name: "", email: "", gruppe: "", nachricht: "", telefon: "", zeit: "egal", teilnehmer: "", strasse: "", zusatz: "", plz: "", ort: "" };
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const adresse = (f: Felder) => lieferadressePruefen({ strasse: f.strasse, zusatz: f.zusatz, plz: f.plz, ort: f.ort });

function pruefe(art: KontaktArt, f: Felder): Fehler {
  const e: Fehler = {};
  if (f.name.trim().length < 2) e.name = "Bitte gib deinen Namen an.";
  if (art === "rueckruf") {
    if (f.telefon.replace(/\D/g, "").length < 6) e.telefon = "Bitte eine Telefonnummer, unter der wir dich erreichen.";
    if (f.email.trim() && !EMAIL.test(f.email)) e.email = "Diese E-Mail-Adresse sieht nicht vollständig aus.";
    return e;
  }
  if (!EMAIL.test(f.email)) e.email = "Diese E-Mail-Adresse sieht nicht vollständig aus.";
  if (art === "kontakt" && f.nachricht.trim().length < 10) e.nachricht = "Ein, zwei Sätze helfen uns weiter (mind. 10 Zeichen).";
  if (art === "musterpaket") {
    if (f.gruppe.trim().length < 3) e.gruppe = "Für welche Gruppe ist das Musterpaket?";
    const a = adresse(f);
    if (a.fehler) e.strasse = a.fehler;
    else if (!a.adresse) e.strasse = "Bitte gib an, wohin wir das Musterpaket schicken sollen.";
  }
  return e;
}

export function KontaktFormular({ startArt = "kontakt" }: { startArt?: KontaktArt }) {
  const [art, setArt] = useState<KontaktArt>(startArt);
  const [f, setF] = useState<Felder>(LEER);
  const [fehler, setFehler] = useState<Fehler>({});
  const [status, setStatus] = useState<"offen" | "sendet" | "fertig" | "fehler">("offen");
  const [serverFehler, setServerFehler] = useState<string | null>(null);
  const bot = useBotSchutz();

  const set = <K extends keyof Felder>(k: K, v: Felder[K]) => {
    setF((x) => ({ ...x, [k]: v }));
    setFehler((e) => ({ ...e, [k]: undefined }));
  };

  const senden = async (e: React.FormEvent) => {
    e.preventDefault();
    const neu = pruefe(art, f);
    setFehler(neu);
    if (Object.keys(neu).length) return;
    setStatus("sendet");
    setServerFehler(null);
    try {
      await apiSenden("/api/anfragen", "POST", {
        art,
        name: f.name.trim(),
        email: f.email.trim(),
        gruppe: f.gruppe.trim(),
        nachricht: f.nachricht.trim(),
        ...(art === "rueckruf" && { telefon: f.telefon.trim(), zeit: f.zeit }),
        ...(art === "musterpaket" && { adresse: adresse(f).adresse, teilnehmer: f.teilnehmer ? Number(f.teilnehmer) : undefined }),
        ...bot.felder(),
      });
      setStatus("fertig");
    } catch (err) {
      setServerFehler(err instanceof Error ? err.message : null);
      setStatus("fehler");
    }
  };

  const danke: Record<KontaktArt, string> = {
    kontakt: "Deine Nachricht ist bei uns angekommen. Wir melden uns in der Regel am nächsten Werktag.",
    rueckruf: "Wir rufen dich zur gewünschten Zeit an, in der Regel innerhalb von zwei Werktagen.",
    musterpaket: "Wir melden uns per Mail, sobald dein Musterpaket unterwegs ist.",
  };

  return (
    <>
      <Seitenkopf eyebrow="Kontakt" titel="Fragen? Sprich mit uns." intro="Schreib uns, lass dich zurückrufen oder fordere ein Musterpaket an." />
      <Container className="max-w-2xl py-12">
        {status === "fertig" ? (
          <Card className="text-center" role="status">
            <div className="mx-auto grid size-12 place-items-center rounded-full bg-money-soft"><Check className="size-6 text-money" aria-hidden /></div>
            <h2 className="mt-3 text-2xl font-bold">Danke, {f.name.split(" ")[0]}!</h2>
            <p className="mt-2 text-ink-muted">{danke[art]}</p>
            <Button variant="secondary" className="mt-5" onClick={() => { setF(LEER); setStatus("offen"); }}>
              Weitere Anfrage
            </Button>
          </Card>
        ) : (
          <Card>
            <form noValidate onSubmit={senden} className="space-y-5">
              {bot.feld}
              <fieldset>
                <legend className="text-fliess font-semibold">Was möchtest du?</legend>
                <div className="mt-2 grid gap-2 sm:grid-cols-3">
                  {ARTEN.map((a) => (
                    <label
                      key={a.art}
                      className={cn(
                        "flex cursor-pointer gap-3 rounded-feld border px-4 py-3 transition-colors has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-primary",
                        art === a.art ? "border-primary bg-primary-soft" : "border-line hover:bg-sand/60",
                      )}
                    >
                      <input type="radio" name="art" value={a.art} checked={art === a.art} onChange={() => { setArt(a.art); setFehler({}); }} className="mt-1 size-4 shrink-0 accent-[var(--color-primary)]" />
                      <span>
                        <span className="block font-semibold">{a.titel}</span>
                        <span className="block text-sm text-ink-muted">{a.text}</span>
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>

              <div className="grid gap-5 sm:grid-cols-2">
                <Feld id="k-name" label="Name" fehler={fehler.name}>
                  <Input value={f.name} onChange={(e) => set("name", e.target.value)} autoComplete="name" maxLength={120} />
                </Feld>
                {art === "rueckruf" ? (
                  <Feld id="k-telefon" label="Telefon" fehler={fehler.telefon}>
                    <Input type="tel" value={f.telefon} onChange={(e) => set("telefon", e.target.value)} autoComplete="tel" maxLength={40} />
                  </Feld>
                ) : (
                  <Feld id="k-email" label="E-Mail" fehler={fehler.email}>
                    <Input type="email" value={f.email} onChange={(e) => set("email", e.target.value)} autoComplete="email" maxLength={200} />
                  </Feld>
                )}
              </div>

              {art === "rueckruf" && (
                <div className="grid gap-5 sm:grid-cols-2">
                  <Feld id="k-zeit" label="Wann erreichen wir dich am besten?">
                    <Select value={f.zeit} onChange={(e) => set("zeit", e.target.value as RueckrufZeit)}>
                      {(Object.keys(RUECKRUF_ZEITEN) as RueckrufZeit[]).map((z) => <option key={z} value={z}>{RUECKRUF_ZEITEN[z]}</option>)}
                    </Select>
                  </Feld>
                  <Feld id="k-email" label="E-Mail" optional hinweis="Falls wir dich nicht erreichen" fehler={fehler.email}>
                    <Input type="email" value={f.email} onChange={(e) => set("email", e.target.value)} autoComplete="email" maxLength={200} />
                  </Feld>
                </div>
              )}

              <Feld id="k-gruppe" label="Verein / Schule / Jahrgang" optional={art !== "musterpaket"} fehler={fehler.gruppe}>
                <Input value={f.gruppe} onChange={(e) => set("gruppe", e.target.value)} maxLength={160} />
              </Feld>

              {art === "musterpaket" && (
                <fieldset className="space-y-4 rounded-feld border border-line p-4">
                  <legend className="px-1 font-semibold">Wohin sollen wir das Musterpaket schicken?</legend>
                  <p className="text-fliess text-ink-muted">
                    Das Musterpaket ist kostenpflichtig: Ihr zahlt je Produkt nur unseren Preis, also den Verkaufspreis ohne den Anteil für eure
                    Kasse. Welche Produkte hineinkommen, schreibst du uns unten bei „Worum geht es?“.
                  </p>
                  <Feld id="k-strasse" label="Straße und Hausnummer" fehler={fehler.strasse}>
                    <Input value={f.strasse} onChange={(e) => set("strasse", e.target.value)} autoComplete="shipping street-address" maxLength={120} />
                  </Feld>
                  <Feld id="k-zusatz" label="Adresszusatz" optional>
                    <Input value={f.zusatz} onChange={(e) => set("zusatz", e.target.value)} maxLength={120} />
                  </Feld>
                  <div className="grid gap-4 sm:grid-cols-[8rem_1fr]">
                    <Feld id="k-plz" label="PLZ">
                      <Input value={f.plz} onChange={(e) => set("plz", e.target.value.replace(/\D/g, "").slice(0, 5))} inputMode="numeric" autoComplete="shipping postal-code" />
                    </Feld>
                    <Feld id="k-ort" label="Ort">
                      <Input value={f.ort} onChange={(e) => set("ort", e.target.value)} autoComplete="shipping address-level2" maxLength={80} />
                    </Feld>
                  </div>
                  <Feld id="k-teilnehmer" label="Wie viele seid ihr ungefähr?" optional>
                    <Input type="number" inputMode="numeric" min={1} max={500} value={f.teilnehmer} onChange={(e) => set("teilnehmer", e.target.value)} />
                  </Feld>
                </fieldset>
              )}

              <Feld
                id="k-nachricht"
                label={art === "kontakt" ? "Deine Nachricht" : "Worum geht es?"}
                optional={art !== "kontakt"}
                fehler={fehler.nachricht}
              >
                <Textarea value={f.nachricht} onChange={(e) => set("nachricht", e.target.value)} maxLength={4000} />
              </Feld>

              {status === "fehler" && <Fehlerzustand titel="Nicht gespeichert" text={serverFehler ?? "Bitte versuch es noch einmal."} />}
              <p className="text-sm text-ink-muted">
                Wir nutzen deine Angaben nur, um deine Anfrage zu bearbeiten. Mehr dazu in der{" "}
                <Link href="/datenschutz" className="font-semibold text-primary hover:underline">Datenschutzerklärung</Link>.
                Du bist ein Unternehmen? <Link href="/partner" className="font-semibold text-primary hover:underline">Für Hersteller & Partner</Link>
              </p>
              <Button type="submit" size="lg" className="w-full sm:w-auto" disabled={status === "sendet"}>
                {status === "sendet" ? <><Loader2 className="animate-spin" /> Wird gesendet …</> : art === "rueckruf" ? "Rückruf anfragen" : art === "musterpaket" ? "Musterpaket anfordern" : "Nachricht senden"}
              </Button>
            </form>
          </Card>
        )}
      </Container>
    </>
  );
}
