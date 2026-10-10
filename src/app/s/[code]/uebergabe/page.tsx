"use client";

import { ArrowLeft, Check, Printer } from "lucide-react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { Fehlerzustand, Leerzustand, Ladezustand } from "@/components/ui/zustaende";
import type { TeilnehmerUebergabe } from "@/data/api";
import { useApi } from "@/lib/useApi";
import { useSeitentitel } from "@/lib/useSeitentitel";
import { cn, euro, zahl } from "@/lib/utils";

// Eigene Übergabeliste für Teilnehmende (Paket 13), über den persönlichen Link (?t=<Schlüssel>).
// Nur die eigenen Bestellungen; die Haken setzt die Kontaktperson im Dashboard, hier nur lesen.
export default function TeilnehmerUebergabeSeite() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-2xl px-4 py-8"><Ladezustand zeilen={4} /></div>}>
      <TeilnehmerUebergabeInhalt />
    </Suspense>
  );
}

function TeilnehmerUebergabeInhalt() {
  const { code } = useParams<{ code: string }>();
  const schluessel = useSearchParams().get("t");
  const { daten, fehler, laedt } = useApi<TeilnehmerUebergabe>(schluessel ? `/api/s/${code}/uebergabe?t=${encodeURIComponent(schluessel)}` : null, { intervall: 30_000 });
  useSeitentitel(daten ? `Übergabeliste ${daten.name}` : fehler || !schluessel ? "Link ungültig" : undefined);
  const zurueck = `/s/${code}${schluessel ? `?t=${encodeURIComponent(schluessel)}` : ""}`;

  if (!daten) {
    if (laedt) return <div className="mx-auto max-w-2xl px-4 py-8"><Ladezustand zeilen={4} /></div>;
    return (
      <div className="mx-auto max-w-2xl px-4 py-12">
        <Fehlerzustand titel="Diesen persönlichen Link gibt es nicht" text="Die Übergabeliste öffnet sich nur über deinen persönlichen Bestell-Link. Frag bei eurer Kontaktperson nach." />
      </div>
    );
  }

  const s = daten.summen;
  return (
    <div className="mx-auto max-w-2xl px-4 py-6 print:max-w-none print:p-0">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href={zurueck} className="inline-flex items-center gap-1 text-sm font-semibold text-ink-muted hover:text-primary">
          <ArrowLeft className="size-4" aria-hidden /> {daten.aktion.gruppenname}
        </Link>
        {daten.bestellungen.length > 0 && <Button variant="secondary" size="sm" onClick={() => window.print()}><Printer /> Drucken</Button>}
      </div>
      <p className="mt-4 text-sm font-semibold uppercase tracking-wider text-ink-muted">Übergabeliste · {daten.aktion.gruppenname}</p>
      <h1 className="mt-1 text-3xl font-bold">Für {daten.name}</h1>

      {!daten.bereit ? (
        <Leerzustand className="mt-6" titel="Noch nicht geliefert" text="Sobald die Lieferung bei eurer Kontaktperson ist, siehst du hier, wem du was bringst." />
      ) : !s || daten.bestellungen.length === 0 ? (
        <Leerzustand className="mt-6" titel="Nichts zu übergeben" text="Zu deinem Link gibt es keine Bestellungen." />
      ) : (
        <>
          <p className="mt-2 text-[15px]">
            {zahl(s.anzahl)} {s.anzahl === 1 ? "Bestellung" : "Bestellungen"} · zu kassieren <strong className="tabular">{euro(s.zuKassieren)}</strong>
            {s.kassiert > 0 && <> · schon kassiert <strong className="tabular text-money">{euro(s.kassiert)}</strong></>}. Bring die Ware vorbei, kassiere bar bei der
            Übergabe und gib das Geld an eure Kontaktperson weiter. Abgehakt wird im Dashboard der Kontaktperson.
          </p>
          <ul className="mt-5 divide-y divide-line rounded-[var(--radius-card)] border border-line bg-surface print:rounded-none">
            {daten.bestellungen.map((b, i) => (
              <li key={i} className="druck-block p-4">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 font-semibold break-words">{b.besteller}</span>
                  <span className="tabular shrink-0 font-bold">{euro(b.betrag)}</span>
                </div>
                <p className="text-sm text-ink-muted">{b.positionen.map((p) => `${p.menge}× ${p.name}`).join(", ")}</p>
                <div className="mt-2 flex flex-wrap gap-2 text-sm">
                  <Haken an={!!b.uebergebenAm} text="übergeben" />
                  <Haken an={!!b.kassiertAm} text="kassiert" />
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

function Haken({ an, text }: { an: boolean; text: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-semibold", an ? "bg-money-soft text-money" : "bg-sand text-ink-muted")}>
      {an && <Check className="size-3.5" strokeWidth={3} aria-hidden />}
      {an ? text : `noch nicht ${text}`}
    </span>
  );
}
