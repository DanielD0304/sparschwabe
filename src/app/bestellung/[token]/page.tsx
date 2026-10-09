"use client";

import { Check, Clock, Loader2, MailCheck, XCircle } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Fehlerzustand, Ladezustand } from "@/components/ui/zustaende";
import { getProdukt } from "@/data/produkte";
import type { EigeneBestellung } from "@/data/api";
import { apiSenden, useApi } from "@/lib/useApi";
import { useSeitentitel } from "@/lib/useSeitentitel";
import { cn, datum, datumZeit, euro } from "@/lib/utils";

// Link aus der Bestätigungsmail: zeigt die eigene Bestellung; ein Klick bestätigt sie.
// Bewusst ein Knopf statt Bestätigung beim Öffnen – Link-Vorschauen von Mailprogrammen sollen nichts bestätigen.
export default function BestellungSeite() {
  const { token } = useParams<{ token: string }>();
  const { daten: geladen, fehler, laedt, neuLaden } = useApi<EigeneBestellung>(`/api/bestellung/${encodeURIComponent(token)}`);
  const [bestaetigt, setBestaetigt] = useState<EigeneBestellung | null>(null);
  const [sendet, setSendet] = useState(false);
  const [sendeFehler, setSendeFehler] = useState<string | null>(null);
  const daten = bestaetigt ?? geladen;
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

  const { aktion, bestellung, werte, zustand } = daten;

  const bestaetigen = async () => {
    setSendet(true);
    setSendeFehler(null);
    try {
      setBestaetigt(await apiSenden<EigeneBestellung>(`/api/bestellung/${encodeURIComponent(token)}`, "POST"));
    } catch (e) {
      setSendeFehler(e instanceof Error ? e.message : "Das hat nicht geklappt.");
      neuLaden(); // z. B. inzwischen verfallen → Seite zeigt den aktuellen Stand
    } finally {
      setSendet(false);
    }
  };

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

      {zustand === "verfallen" && (
        <Button asChild variant="secondary" className="mt-6 w-full"><Link href={`/s/${aktion.code}`}>Zum Sammel-Link</Link></Button>
      )}
    </div>
  );
}
