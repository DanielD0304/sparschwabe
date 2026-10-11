"use client";

import { Download, Receipt } from "lucide-react";
import { Badge, Card } from "@/components/ui/misc";
import type { DashboardDaten } from "@/data/api";
import type { Aktion, AktionStatus } from "@/data/types";
import { cn, datum, euro } from "@/lib/utils";

const tag = (t: string) => datum(`${t}T12:00:00Z`);
const iban = (i: string) => i.replace(/(.{4})/g, "$1 ").trim();

// Abrechnung im Dashboard (Paket 12): dieselben Zahlen wie auf der Rechnung, vom Server berechnet.
// Vor der Rechnung „vorläufig“, danach mit Rechnungsnummer und PDF. Bezahlt wird bar oder per Überweisung.
export function Abrechnung({
  aktion,
  status,
  abrechnung,
  rechnungen,
  token,
}: {
  aktion: Aktion;
  status: AktionStatus;
  abrechnung: DashboardDaten["abrechnung"];
  rechnungen: DashboardDaten["rechnungen"];
  token: string | null;
}) {
  const { berechnung: b, stand, rechnung, vorlaeufig, bank } = abrechnung;
  const boni = b.gutschriften.reduce((s, g) => s + g.betrag, 0);
  // Bezahlt: Status vom Team gesetzt – oder die vermerkten Zahlungen decken die gestellte Rechnung schon
  const bezahlt = status === "bezahlt" || status === "abgeschlossen" || (!vorlaeufig && stand.betrag > 0 && stand.gedeckt);
  const sammeln = status === "laufend" || status === "pausiert";
  const pdf = (id: string) => `/api/aktionen/${aktion.code}/rechnungen/${id}${token ? `?k=${encodeURIComponent(token)}` : ""}`;

  return (
    <Card>
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="flex items-center gap-2 text-xl font-bold"><Receipt className="size-5" aria-hidden /> Abrechnung</h2>
        {bezahlt ? <Badge ton="money">Bezahlt</Badge> : vorlaeufig ? <Badge ton="warning">Vorläufig</Badge> : <Badge ton="primary">Rechnung {rechnung?.nummer}</Badge>}
      </div>
      <p className="mt-1 text-fliess text-ink-muted">
        {vorlaeufig
          ? sammeln
            ? "Stand heute – ändert sich mit jeder Bestellung. Die Rechnung bekommst du nach der Lieferung."
            : "Vorläufig – die Rechnung bekommst du nach der Lieferung von uns."
          : `Rechnung vom ${rechnung?.datum ? tag(rechnung.datum) : ""}.`}
      </p>

      <dl className="mt-4 divide-y divide-line rounded-feld border border-line text-fliess">
        <Zeile label="Gesamtumsatz eurer Gruppe" wert={euro(b.umsatzGruppe)} hinweis="zahlen eure Bestellenden bei der Übergabe" />
        <Zeile label="Euer Anteil" wert={euro(b.gruppenanteil)} ton="money" hinweis="bleibt bei euch" />
        {boni > 0 && <Zeile label="Boni aus dem Kampagnenweg" wert={euro(boni)} ton="money" hinweis="ziehen wir von der Rechnung ab" />}
        <Zeile label={`Betrag an uns${vorlaeufig ? " (vorläufig)" : ""}`} wert={euro(stand.betrag)} stark />
        {stand.bezahlt > 0 && <Zeile label="Schon bezahlt" wert={euro(stand.bezahlt)} />}
        {!bezahlt && stand.bezahlt > 0 && <Zeile label="Noch offen" wert={euro(stand.offen)} stark />}
      </dl>

      {bezahlt ? (
        <p className="mt-4 rounded-feld bg-money-soft p-3 text-fliess font-semibold text-money">Eure Zahlung ist bei uns eingegangen – danke!</p>
      ) : (
        stand.betrag > 0 && (
          <div className="mt-4 rounded-feld bg-sand/50 p-4 text-fliess">
            <p>
              <strong>So zahlst du:</strong> bar an unser Team oder per Überweisung – eine Online-Zahlung gibt es nicht.{" "}
              {abrechnung.faelligAm ? (
                <>Zahlbar bis <strong className={cn(stand.ueberfaellig && "text-danger")}>{tag(abrechnung.faelligAm)}</strong>{stand.ueberfaellig && " (überfällig)"}.</>
              ) : (
                <>Zahlungsziel: {abrechnung.zahlungszielTage} Tage nach Rechnungsdatum.</>
              )}
            </p>
            {bank.iban ? (
              <dl className="mt-3 grid gap-x-4 gap-y-1 sm:grid-cols-[10rem_1fr]">
                <dt className="text-ink-muted">Kontoinhaber</dt>
                <dd>{bank.inhaber}</dd>
                <dt className="text-ink-muted">IBAN</dt>
                <dd className="tabular font-semibold">{iban(bank.iban)}</dd>
                {bank.bic && (<><dt className="text-ink-muted">BIC</dt><dd className="tabular">{bank.bic}</dd></>)}
                <dt className="text-ink-muted">Verwendungszweck</dt>
                <dd className="tabular font-semibold">{abrechnung.verwendungszweck}</dd>
              </dl>
            ) : (
              <p className="mt-2 text-ink-muted">Die Bankverbindung steht auf der Rechnung. Verwendungszweck: {abrechnung.verwendungszweck}</p>
            )}
          </div>
        )
      )}

      {rechnungen.length > 0 && (
        <ul className="mt-4 space-y-2">
          {rechnungen.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-2 text-fliess">
              <a
                href={pdf(r.id)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 font-semibold text-primary hover:underline"
              >
                <Download className="size-4" aria-hidden />
                {r.art === "storno" ? "Stornorechnung" : "Rechnung"} {r.nummer} (PDF)
              </a>
              <span className="tabular text-sm text-ink-muted">{euro(r.betrag)}{r.datum && ` · ${tag(r.datum)}`}</span>
              {r.status === "storniert" && <Badge>storniert</Badge>}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function Zeile({ label, wert, hinweis, ton, stark }: { label: string; wert: string; hinweis?: string; ton?: "money"; stark?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4 px-4 py-2.5">
      <dt>
        <span className={cn(stark && "font-bold")}>{label}</span>
        {hinweis && <span className="block text-sm text-ink-muted">{hinweis}</span>}
      </dt>
      <dd className={cn("tabular whitespace-nowrap", stark ? "font-display text-xl font-bold" : "font-semibold", ton === "money" && "text-money")}>{wert}</dd>
    </div>
  );
}
