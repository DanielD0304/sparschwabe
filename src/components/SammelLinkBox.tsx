"use client";

import { Check, Copy, ExternalLink, Link2, MessageCircle, UserPlus } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { Aktion } from "@/data/types";
import { cn } from "@/lib/utils";
import { Button } from "./ui/button";

type AktionKurz = Pick<Aktion, "code" | "gruppenname" | "projekt">;

export const absolut = (pfad: string) => (typeof window === "undefined" ? pfad : `${window.location.origin}${pfad}`);

export function whatsappText(aktion: AktionKurz, url: string) {
  return `Hallo! ${aktion.gruppenname} sammelt für „${aktion.projekt}“. Wer mag, kann hier ein kleines Geschenk bestellen – ein Teil jedes Einkaufs geht direkt an uns: ${url}`;
}

export function mitmachenText(aktion: AktionKurz, url: string) {
  return `Hi zusammen! Für „${aktion.projekt}“ holt sich bitte jede:r hier den eigenen Bestell-Link – einfach Namen eintragen, dann zählen eure Bestellungen für euch: ${url}`;
}

// Kopieren mit Rückmeldung; fällt ohne Clipboard-API auf „bitte manuell kopieren“ zurück.
export function useKopieren() {
  const [status, setStatus] = useState<"ok" | "fehler" | null>(null);
  const kopieren = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setStatus("ok");
    } catch {
      setStatus("fehler");
    }
    setTimeout(() => setStatus(null), 2500);
  };
  return { status, kopieren };
}

function LinkTeilen({
  id,
  titel,
  icon: Icon,
  text,
  pfad,
  nachricht,
  dunkel,
  className,
  oeffnenLabel,
}: {
  id: string;
  titel: string;
  icon: typeof Link2;
  text: string;
  pfad: string;
  nachricht: (url: string) => string;
  dunkel?: boolean;
  className?: string;
  oeffnenLabel: string;
}) {
  const [url, setUrl] = useState(pfad);
  const { status, kopieren } = useKopieren();
  useEffect(() => setUrl(absolut(pfad)), [pfad]);

  return (
    <div className={cn("rounded-card p-5 sm:p-6", dunkel ? "bg-ink text-white" : "border-2 border-primary/30 bg-primary-soft/50", className)}>
      <p className={cn("flex items-center gap-2 font-bold", dunkel ? "text-white" : "text-primary-hover")}>
        <Icon className="size-5" aria-hidden /> {titel}
      </p>
      <p className={cn("mt-1 text-fliess", dunkel ? "text-white/75" : "text-ink-muted")}>{text}</p>
      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <label htmlFor={id} className="sr-only">{titel}</label>
        <input
          id={id}
          readOnly
          value={url}
          onFocus={(e) => e.currentTarget.select()}
          className="tabular h-11 min-w-0 flex-1 rounded-full border border-line bg-white px-4 text-fliess font-semibold text-ink"
        />
        <Button type="button" variant={dunkel ? "secondary" : "primary"} onClick={() => kopieren(url)} aria-live="polite">
          {status === "ok" ? <><Check /> Kopiert</> : status === "fehler" ? <>Bitte manuell kopieren</> : <><Copy /> Kopieren</>}
        </Button>
      </div>
      <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        <Button asChild variant="whatsapp" className="flex-1">
          <a href={`https://wa.me/?text=${encodeURIComponent(nachricht(url))}`} target="_blank" rel="noopener noreferrer">
            <MessageCircle /> Per WhatsApp teilen
          </a>
        </Button>
        <Button asChild variant={dunkel ? "ghost" : "secondary"} className={cn(dunkel && "text-white hover:bg-white/10")}>
          <Link href={pfad} target="_blank">
            <ExternalLink /> {oeffnenLabel}
          </Link>
        </Button>
      </div>
    </div>
  );
}

// Persönlicher Bestell-Link einer Person: Alles, was darüber bestellt wird, zählt für sie.
export function PersoenlicherLinkBox({ aktion, schluessel, name, className }: { aktion: AktionKurz; schluessel: string; name: string; className?: string }) {
  return (
    <LinkTeilen
      id={`link-${aktion.code}`}
      titel="Diesen Link weitergeben"
      icon={Link2}
      text={`Jede Bestellung über diesen Link zählt für ${name} und kommt mit in dieselbe Lieferung.`}
      pfad={`/s/${aktion.code}?t=${encodeURIComponent(schluessel)}`}
      nachricht={(url) => whatsappText(aktion, url)}
      className={className}
      oeffnenLabel="Bestellseite ansehen"
    />
  );
}

// Der eine Link, den die Kontaktperson in die Gruppe schickt: Jede:r erstellt sich darüber den eigenen Bestell-Link.
// Bestellen kann man darüber nicht – nur über die persönlichen Links.
export function MitmachenLinkBox({ aktion, className, dunkel = false }: { aktion: AktionKurz; className?: string; dunkel?: boolean }) {
  return (
    <LinkTeilen
      id={`mitmachen-${aktion.code}`}
      titel="Euer Gruppen-Link"
      icon={UserPlus}
      text="In die Klassen-, Mannschafts- oder Elterngruppe schicken: Jede:r trägt den eigenen Namen ein und bekommt einen persönlichen Bestell-Link für Familie und Freunde."
      pfad={`/mitmachen/${aktion.code}`}
      nachricht={(url) => mitmachenText(aktion, url)}
      dunkel={dunkel}
      className={className}
      oeffnenLabel="Seite ansehen"
    />
  );
}
