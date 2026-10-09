"use client";

import { Check, Clock, Loader2, MailCheck, Pencil, ShoppingBag, XCircle } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import { type Korb, korbAendern, korbAusPositionen, positionenAusKorb, ProduktAuswahl } from "@/components/ProduktAuswahl";
import { Button } from "@/components/ui/button";
import { Fehlerzustand, Ladezustand } from "@/components/ui/zustaende";
import { getProdukt } from "@/data/produkte";
import type { EigeneBestellung } from "@/data/api";
import { bestellWerte } from "@/lib/berechnungen";
import { apiSenden, useApi } from "@/lib/useApi";
import { useSeitentitel } from "@/lib/useSeitentitel";
import { cn, datum, datumZeit, euro } from "@/lib/utils";

// Link aus der Bestätigungsmail: zeigt die eigene Bestellung; ein Klick bestätigt sie.
// Bewusst ein Knopf statt Bestätigung beim Öffnen – Link-Vorschauen von Mailprogrammen sollen nichts bestätigen.
// Bestätigte Bestellungen lassen sich bis Bestellschluss ändern oder stornieren.
export default function BestellungSeite() {
  const { token } = useParams<{ token: string }>();
  const { daten: geladen, fehler, laedt, neuLaden } = useApi<EigeneBestellung>(`/api/bestellung/${encodeURIComponent(token)}`);
  // Antwort der letzten Aktion (bestätigen, ändern, stornieren) – aktueller als der geladene Stand
  const [aktualisiert, setAktualisiert] = useState<EigeneBestellung | null>(null);
  const [sendet, setSendet] = useState(false);
  const [sendeFehler, setSendeFehler] = useState<string | null>(null);
  const [modus, setModus] = useState<"ansicht" | "aendern" | "storno">("ansicht");
  const [korb, setKorb] = useState<Korb>({});
  const [meldung, setMeldung] = useState<string | null>(null);
  const neuePositionen = useMemo(() => positionenAusKorb(korb), [korb]);
  const daten = aktualisiert ?? geladen;
  useSeitentitel(daten ? `Deine Bestellung für ${daten.aktion.gruppenname}` : fehler ? "Bestellung nicht gefunden" : undefined);

  if (laedt && !daten) return <div className="mx-auto max-w-2xl px-4 py-8"><Ladezustand zeilen={4} /></div>;
  if (!daten) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12">
        {fehler?.status === 404 ? (
          <Fehlerzustand titel="Diese Bestellung haben wir nicht gefunden" text="Bitte prüfe, ob du den Link aus der Mail vollständig geöffnet hast." />
        ) : (
          <Fehlerzustand
            titel="Die Seite konnte nicht geladen werden"
            text={fehler?.text ?? "Bitte später noch einmal versuchen."}
            aktion={<Button variant="secondary" onClick={() => neuLaden()}>Erneut versuchen</Button>}
          />
        )}
      </div>
    );
  }

  const { aktion, bestellung, werte, zustand, aenderbar } = daten;
  const url = `/api/bestellung/${encodeURIComponent(token)}`;

  const senden = async (method: "POST" | "PATCH" | "DELETE", body: unknown, erfolg: string | null) => {
    setSendet(true);
    setSendeFehler(null);
    setMeldung(null);
    try {
      setAktualisiert(await apiSenden<EigeneBestellung>(url, method, body));
      setModus("ansicht");
      setMeldung(erfolg);
      window.scrollTo({ top: 0 });
    } catch (e) {
      setSendeFehler(e instanceof Error ? e.message : "Das hat nicht geklappt.");
      // z. B. inzwischen verfallen oder Bestellschluss vorbei → Seite zeigt den aktuellen Stand
      setModus("ansicht");
      setAktualisiert(null);
      neuLaden();
    } finally {
      setSendet(false);
    }
  };
  const bestaetigen = () => senden("POST", undefined, null);
  const speichern = () => senden("PATCH", { positionen: neuePositionen }, "Deine Änderung ist gespeichert. Die neue Aufstellung kommt auch per Mail.");
  const stornieren = () => senden("DELETE", undefined, null);
  const aendernStarten = () => {
    setKorb(korbAusPositionen(bestellung.positionen));
    setSendeFehler(null);
    setMeldung(null);
    setModus("aendern");
    window.scrollTo({ top: 0 });
  };

  // ---------- Bestellung ändern: dieselbe Produktauswahl wie beim Sammel-Link ----------
  if (modus === "aendern" && aenderbar) {
    const neu = bestellWerte({ positionen: neuePositionen });
    return (
      <div className="mx-auto max-w-2xl px-4 pb-36 pt-8">
        <h1 className="text-2xl font-bold sm:text-3xl">Bestellung ändern</h1>
        <p className="mt-2 text-[15px] text-ink-muted">
          Pass die Mengen an und speichere. Das geht bis zum Bestellschluss am {datum(aktion.endDatum)}. Name und E-Mail lassen sich nicht ändern.
        </p>
        <ProduktAuswahl korb={korb} bisher={korbAusPositionen(bestellung.positionen)} onAendern={(id, delta) => setKorb((k) => korbAendern(k, id, delta))} />
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-8px_24px_rgba(0,0,0,0.08)] backdrop-blur">
          <div className="mx-auto flex max-w-2xl flex-wrap items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1.5 text-sm text-ink-muted">
                <ShoppingBag className="size-4" aria-hidden /> {neu.artikel} Artikel · <span className="tabular">{euro(neu.umsatz)}</span>
              </p>
              {neuePositionen.length === 0 && <p className="text-sm font-semibold">Wähl mindestens einen Artikel – oder storniere die Bestellung.</p>}
            </div>
            <Button variant="ghost" onClick={() => setModus("ansicht")} disabled={sendet}>Abbrechen</Button>
            <Button size="lg" onClick={speichern} disabled={sendet || neuePositionen.length === 0}>
              {sendet ? <Loader2 className="animate-spin" aria-hidden /> : <Check aria-hidden />} Änderung speichern
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const kopf = {
    unbestaetigt: { icon: MailCheck, ton: "bg-ink", titel: "Bitte bestätige deine Bestellung", text: "Erst nach deiner Bestätigung zählt die Bestellung für die Gruppe." },
    bestaetigt: {
      icon: Check,
      ton: "bg-money",
      titel: `Danke, ${bestellung.besteller.name.split(" ")[0]}!`,
      text: `Deine Bestellung ist bestätigt und bringt ${aktion.gruppenname} ${euro(werte.gruppenanteil)} für „${aktion.projekt}“.`,
    },
    verfallen: {
      icon: Clock,
      ton: "bg-ink",
      titel: "Der Bestätigungslink ist abgelaufen",
      text: `Diese Bestellung wurde nicht rechtzeitig bestätigt und zählt nicht. Wenn du noch bestellen möchtest, nutz bitte noch einmal den Sammel-Link von ${aktion.gruppenname}.`,
    },
    storniert: { icon: XCircle, ton: "bg-ink", titel: "Diese Bestellung wurde storniert", text: "Sie zählt nicht und wird nicht geliefert." },
  }[zustand];
  const Icon = kopf.icon;

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <div className={cn("rounded-[var(--radius-card)] p-6 text-center text-white sm:p-10", kopf.ton)} aria-live="polite">
        <div className="mx-auto grid size-14 place-items-center rounded-full bg-white/20"><Icon className="size-8" aria-hidden /></div>
        <h1 className="mt-4 text-3xl font-bold">{kopf.titel}</h1>
        <p className="mt-2 text-white/85">{kopf.text}</p>
        {zustand === "unbestaetigt" && (
          <Button size="lg" variant="secondary" className="mt-5" onClick={bestaetigen} disabled={sendet}>
            {sendet ? <Loader2 className="animate-spin" aria-hidden /> : <Check aria-hidden />} Bestellung bestätigen
          </Button>
        )}
        {sendeFehler && <p role="alert" className="mt-3 font-semibold">{sendeFehler}</p>}
        {meldung && <p className="mt-3 font-semibold">{meldung}</p>}
      </div>

      <div className="mt-6 rounded-[var(--radius-card)] border border-line bg-surface p-5">
        <h2 className="text-lg font-bold">Deine Bestellung bei {aktion.gruppenname}</h2>
        <p className="mt-1 text-sm text-ink-muted">
          {bestellung.besteller.name} · bestellt am {datumZeit(bestellung.datum)}
          {bestellung.verkauftVon && ` · bei ${bestellung.verkauftVon}`}
          {zustand === "bestaetigt" && bestellung.bestaetigtAm && ` · bestätigt am ${datumZeit(bestellung.bestaetigtAm)}`}
        </p>
        <ul className="mt-3 space-y-1.5 text-[15px]">
          {bestellung.positionen.map((p) => {
            const pr = getProdukt(p.produktId);
            if (!pr) return null;
            return (
              <li key={p.produktId} className="flex justify-between gap-3">
                <span>{p.menge}× {pr.name}</span>
                <span className="tabular">{euro(pr.vk * p.menge)}</span>
              </li>
            );
          })}
        </ul>
        <div className="mt-3 flex justify-between border-t border-line pt-3 font-bold">
          <span>Summe</span><span className="tabular">{euro(werte.umsatz)}</span>
        </div>
        <p className="mt-3 text-sm text-ink-muted">
          Bezahlt wird bei Übergabe an die Gruppe – nicht online. Bestellschluss ist am {datum(aktion.endDatum)}, danach liefern wir alles gesammelt an die Gruppe.
        </p>
      </div>

      {aenderbar && modus === "ansicht" && (
        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          <Button variant="secondary" onClick={aendernStarten}><Pencil aria-hidden /> Bestellung ändern</Button>
          <Button variant="ghost" onClick={() => { setSendeFehler(null); setMeldung(null); setModus("storno"); }}><XCircle aria-hidden /> Bestellung stornieren</Button>
        </div>
      )}
      {aenderbar && modus === "storno" && (
        <div className="mt-6 rounded-[var(--radius-card)] border border-line bg-danger-soft p-5" role="group" aria-labelledby="storno-frage">
          <p id="storno-frage" className="font-semibold">Bestellung wirklich stornieren?</p>
          <p className="mt-1 text-sm">Sie zählt dann nicht mehr und wird nicht geliefert. Das lässt sich nicht rückgängig machen – du kannst aber jederzeit neu bestellen.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="danger" onClick={stornieren} disabled={sendet}>
              {sendet ? <Loader2 className="animate-spin" aria-hidden /> : <XCircle aria-hidden />} Ja, stornieren
            </Button>
            <Button variant="ghost" onClick={() => setModus("ansicht")} disabled={sendet}>Nein, behalten</Button>
          </div>
        </div>
      )}
      {zustand === "bestaetigt" && !aenderbar && (
        <p className="mt-6 rounded-xl bg-sand/70 p-4 text-center text-[15px]">
          Der Bestellschluss ist vorbei. Änderungen bitte direkt mit {aktion.gruppenname} klären.
        </p>
      )}

      {zustand === "verfallen" && (
        <Button asChild variant="secondary" className="mt-6 w-full"><Link href={`/s/${aktion.code}`}>Zum Sammel-Link</Link></Button>
      )}
    </div>
  );
}
