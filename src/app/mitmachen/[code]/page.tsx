"use client";

// Mitmachen-Link: Jede:r aus der Gruppe trägt den eigenen Namen ein und bekommt den persönlichen Bestell-Link.
// Bestellungen über diesen Link werden automatisch dieser Person zugeordnet (Rangliste, Packliste).
import { Check, Copy, Loader2, MessageCircle, UserPlus } from "lucide-react";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useBotSchutz } from "@/components/BotSchutz";
import { absolut, useKopieren, whatsappText } from "@/components/SammelLinkBox";
import { Button } from "@/components/ui/button";
import { Feld, Input } from "@/components/ui/form";
import { Card } from "@/components/ui/misc";
import { Fehlerzustand, Ladezustand } from "@/components/ui/zustaende";
import type { MitmachenAntwort, OeffentlicheAktion } from "@/data/api";
import { aktionPhase } from "@/lib/berechnungen";
import { ablage, apiSenden, useApi } from "@/lib/useApi";
import { useSeitentitel } from "@/lib/useSeitentitel";
import { datum, kurzName } from "@/lib/utils";

const merkSchluessel = (code: string) => `sparschwabe:ich:${code.toUpperCase()}`;

type Ich = MitmachenAntwort["teilnehmer"];

export default function MitmachenPage() {
  const { code } = useParams<{ code: string }>();
  // Auf diesem Gerät schon eingetragen? Der Server bestätigt den gemerkten Schlüssel (persoenlich ≠ null).
  // Einträge aus der Zeit vor Paket 06 (mit ID statt Schlüssel) werden ignoriert; erneut eintragen liefert denselben Eintrag.
  const [gemerkt, setGemerkt] = useState<Ich | null>(null);
  useEffect(() => {
    const g = ablage.lesen<Partial<Ich>>(merkSchluessel(code));
    if (g?.name && g.schluessel) setGemerkt({ name: g.name, schluessel: g.schluessel });
  }, [code]);
  const { daten, fehler, laedt, neuLaden } = useApi<OeffentlicheAktion>(`/api/s/${code}${gemerkt ? `?t=${encodeURIComponent(gemerkt.schluessel)}` : ""}`);
  const [ich, setIch] = useState<Ich | null>(null);
  const [name, setName] = useState("");
  const [eingabeFehler, setEingabeFehler] = useState<string | undefined>();
  const [sendet, setSendet] = useState(false);
  const bot = useBotSchutz();
  const aktion = daten?.aktion;
  useSeitentitel(aktion ? `Mitmachen: ${aktion.gruppenname}` : fehler ? "Aktion nicht gefunden" : undefined);

  useEffect(() => {
    if (gemerkt && daten?.persoenlich) setIch(gemerkt);
  }, [gemerkt, daten]);
  const vorschau = kurzName(name);

  if (laedt && !daten) return <div className="mx-auto max-w-xl px-4 py-8"><Ladezustand zeilen={3} /></div>;
  if (!aktion) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12">
        <Fehlerzustand
          titel={fehler?.status === 404 ? "Diese Aktion gibt es nicht" : "Die Seite konnte nicht geladen werden"}
          text={fehler?.status === 404 ? "Bitte prüf den Link oder frag bei eurer Kontaktperson nach." : fehler?.text}
        />
      </div>
    );
  }

  const phase = aktionPhase(aktion);
  const offen = phase === "sammeln" || phase === "vorbereitung";

  const eintragen = async (e: React.FormEvent) => {
    e.preventDefault();
    const n = kurzName(name);
    if (!n || n.length < 2) {
      setEingabeFehler("Bitte gib deinen Vornamen und den ersten Buchstaben deines Nachnamens ein, z. B. „Lena M.“.");
      return;
    }
    setSendet(true);
    setEingabeFehler(undefined);
    try {
      const { teilnehmer } = await apiSenden<MitmachenAntwort>(`/api/s/${aktion.code}/teilnehmer`, "POST", { name: n, ...bot.felder() });
      ablage.schreiben(merkSchluessel(aktion.code), teilnehmer);
      setIch(teilnehmer);
      neuLaden();
    } catch (err) {
      setEingabeFehler(err instanceof Error ? err.message : "Das hat nicht geklappt.");
    }
    setSendet(false);
  };

  return (
    <div className="mx-auto max-w-xl px-4 py-6 sm:py-10">
      <section className="rounded-[var(--radius-card)] bg-ink p-5 text-white sm:p-7">
        <p className="text-sm font-semibold text-[#f7a58c]">Mitmachen · Bestellschluss {datum(aktion.endDatum)}</p>
        <h1 className="mt-2 text-[1.6rem] font-bold leading-tight sm:text-3xl">
          {aktion.gruppenname} sammelt für {aktion.projekt}
        </h1>
        <p className="mt-2 text-white/75">{aktion.teilnehmerAnzahl} {aktion.teilnehmerAnzahl === 1 ? "Person ist" : "Personen sind"} schon dabei.</p>
      </section>

      {ich ? (
        <PersoenlicherLink aktion={aktion} ich={ich} onNeu={() => { ablage.loeschen(merkSchluessel(aktion.code)); setIch(null); setGemerkt(null); setName(""); }} />
      ) : !offen ? (
        <Card className="mt-6 text-center">
          <p className="font-semibold">
            {phase === "pausiert"
              ? "Die Aktion ist gerade pausiert – bitte versuch es später noch einmal."
              : phase === "storniert"
                ? "Diese Aktion wurde abgesagt."
                : "Der Bestellschluss ist vorbei – neue Teilnehmende sind nicht mehr möglich."}
          </p>
        </Card>
      ) : (
        <Card className="mt-6">
          <h2 className="flex items-center gap-2 text-xl font-bold"><UserPlus className="size-5 text-primary" aria-hidden /> Hol dir deinen Bestell-Link</h2>
          <p className="mt-1 text-[15px] text-ink-muted">
            Trag deinen Namen ein. Du bekommst einen Link, den du an Familie und Freunde schickst – alles, was darüber bestellt
            wird, zählt für dich und landet nach Bestellschluss in deiner Tüte.
          </p>
          <form onSubmit={eintragen} noValidate className="mt-5 space-y-4">
            {bot.feld}
            <Feld
              id="m-name"
              label="Dein Vorname und der erste Buchstabe deines Nachnamens"
              hinweis={vorschau ? `So sieht deine Gruppe dich: „${vorschau}“` : "Zum Beispiel „Lena M.“ – mehr braucht es nicht. Den vollen Nachnamen speichern wir nicht."}
              fehler={eingabeFehler}
            >
              <Input value={name} onChange={(e) => { setName(e.target.value); setEingabeFehler(undefined); }} autoComplete="given-name" maxLength={60} />
            </Feld>
            <Button type="submit" size="lg" className="w-full" disabled={sendet}>
              {sendet ? <><Loader2 className="animate-spin" /> Wird eingetragen …</> : "Meinen Link erstellen"}
            </Button>
          </form>
        </Card>
      )}
    </div>
  );
}

function PersoenlicherLink({ aktion, ich, onNeu }: { aktion: OeffentlicheAktion["aktion"]; ich: Ich; onNeu: () => void }) {
  const pfad = `/s/${aktion.code}?t=${encodeURIComponent(ich.schluessel)}`;
  const [url, setUrl] = useState(pfad);
  const { status, kopieren } = useKopieren();
  useEffect(() => setUrl(absolut(pfad)), [pfad]);

  return (
    <Card className="mt-6 border-2 border-money/40">
      <p className="flex items-center gap-2 font-bold text-money"><Check className="size-5" aria-hidden /> Du bist dabei, {ich.name}!</p>
      <p className="mt-1 text-[15px] text-ink-muted">Das ist dein persönlicher Bestell-Link. Speicher ihn dir oder schick ihn direkt weiter:</p>
      <label htmlFor="mein-link" className="sr-only">Dein persönlicher Link</label>
      <input
        id="mein-link"
        readOnly
        value={url}
        onFocus={(e) => e.currentTarget.select()}
        className="mt-4 h-11 w-full rounded-full border border-line bg-white px-4 text-[15px] font-semibold"
      />
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <Button type="button" onClick={() => kopieren(url)} className="flex-1" aria-live="polite">
          {status === "ok" ? <><Check /> Kopiert</> : status === "fehler" ? "Bitte manuell kopieren" : <><Copy /> Link kopieren</>}
        </Button>
        <Button asChild variant="whatsapp" className="flex-1">
          <a href={`https://wa.me/?text=${encodeURIComponent(whatsappText(aktion, url))}`} target="_blank" rel="noopener noreferrer">
            <MessageCircle /> Per WhatsApp teilen
          </a>
        </Button>
      </div>
      <p className="mt-4 text-sm text-ink-muted">
        Haustür-Bestellungen trägt eure Kontaktperson im Dashboard ein. Bezahlt wird bar bei der Übergabe.{" "}
        <button type="button" onClick={onNeu} className="font-semibold text-primary hover:underline">Nicht du? Anderen Namen eintragen</button>
      </p>
    </Card>
  );
}
