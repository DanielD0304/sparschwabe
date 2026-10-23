"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { OeffentlicheAktion } from "@/data/api";
import { AKTION_TYP_LABEL } from "@/data/types";
import { aktionStatus, STATUS_LABEL, STATUS_TON } from "@/lib/berechnungen";
import { euroGanz, zahl } from "@/lib/utils";
import { Betrag } from "./Betrag";
import { Fortschritt } from "./Fortschritt";
import { Badge, Card } from "./ui/misc";

export function AktionKarte({
  aktion,
  kennzahlen,
  dashboardLink,
  bestellLink,
}: {
  aktion: OeffentlicheAktion["aktion"];
  kennzahlen: OeffentlicheAktion["kennzahlen"];
  dashboardLink: string | null;
  bestellLink: string | null;
}) {
  const status = aktionStatus(aktion);
  return (
    <Card className="flex flex-col">
      <div className="flex flex-wrap items-center gap-2">
        <Badge>{AKTION_TYP_LABEL[aktion.typ]}</Badge>
        <Badge ton={STATUS_TON[status]}>{STATUS_LABEL[status]}</Badge>
      </div>
      <h3 className="mt-3 text-xl font-bold">{aktion.gruppenname}</h3>
      <p className="text-ink-muted">sammelt für: {aktion.projekt}</p>
      <div className="mt-5 flex items-end justify-between gap-3">
        <Betrag wert={kennzahlen.gruppenanteil} className="font-display text-3xl font-extrabold text-money" />
        <span className="tabular text-sm text-ink-muted">von {euroGanz(aktion.zielbetrag)}</span>
      </div>
      <Fortschritt anteil={kennzahlen.fortschritt} label={`Fortschritt ${aktion.gruppenname}`} className="mt-2" />
      <p className="mt-2 text-sm text-ink-muted">
        {zahl(kennzahlen.artikel)} Artikel · {kennzahlen.bestellungen} Bestellungen · {aktion.teilnehmerAnzahl} Leute
      </p>
      <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 border-t border-line pt-4 text-fliess font-semibold">
        {dashboardLink && (
          <Link href={dashboardLink} className="inline-flex items-center gap-1 text-primary hover:underline">
            Dashboard ansehen <ArrowRight className="size-4" aria-hidden />
          </Link>
        )}
        {bestellLink && (
          <Link href={bestellLink} className="inline-flex items-center gap-1 text-primary hover:underline">
            Bestell-Link ansehen <ArrowRight className="size-4" aria-hidden />
          </Link>
        )}
      </div>
    </Card>
  );
}
