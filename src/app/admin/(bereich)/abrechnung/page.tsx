"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Badge, Card } from "@/components/ui/misc";
import { Fehlerzustand, Leerzustand, Ladezustand } from "@/components/ui/zustaende";
import type { AdminDaten } from "@/data/api";
import { aktionStatus, STATUS_LABEL, STATUS_TON } from "@/lib/berechnungen";
import { useApi } from "@/lib/useApi";
import { useSeitentitel } from "@/lib/useSeitentitel";
import { cn, datum, euro } from "@/lib/utils";

const tag = (t: string) => datum(`${t}T12:00:00Z`);

// Offene Beträge (Paket 12): gestellte Rechnungen mit Restbetrag nach Fälligkeit, überfällige oben und rot.
// Darunter gelieferte Aktionen, für die noch keine Rechnung gestellt ist. Bezahlt wird außerhalb der Website.
export default function AbrechnungPage() {
  const { daten, fehler, laedt, neuLaden } = useApi<AdminDaten>("/api/admin/daten", { intervall: 30_000 });
  useSeitentitel("Offene Beträge");

  if (!daten) {
    if (laedt) return <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6"><Ladezustand zeilen={5} /></div>;
    return (
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <Fehlerzustand titel="Daten konnten nicht geladen werden" text={fehler?.text} aktion={<Button variant="secondary" onClick={() => neuLaden()}>Erneut versuchen</Button>} />
      </div>
    );
  }

  const zeilen = daten.aktionen.map((a) => ({ a, status: aktionStatus(a), ab: daten.abrechnungen[a.code] })).filter((z) => z.ab);
  const offen = zeilen
    .filter((z) => !z.ab.vorlaeufig && z.ab.stand.offen > 0)
    .sort((x, y) => (x.ab.faelligAm ?? "").localeCompare(y.ab.faelligAm ?? ""));
  const ohneRechnung = zeilen.filter((z) => z.ab.vorlaeufig && z.status === "geliefert").sort((x, y) => (x.a.liefertermin ?? "").localeCompare(y.a.liefertermin ?? ""));
  const summe = offen.reduce((s, z) => s + z.ab.stand.offen, 0);
  const ueberfaellig = offen.filter((z) => z.ab.stand.ueberfaellig);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
      <h1 className="text-3xl font-bold sm:text-4xl">Offene Beträge</h1>
      <p className="mt-1 text-ink-muted">
        Gestellte Rechnungen abzüglich vermerkter Zahlungen. Zahlungen vermerkst du auf der Seite der Aktion (Klick auf den Namen).
      </p>

      <dl className="mt-6 grid gap-3 sm:grid-cols-3">
        <Kachel label="Offen gesamt" wert={euro(summe)} />
        <Kachel label="Rechnungen offen" wert={String(offen.length)} />
        <Kachel label="Davon überfällig" wert={String(ueberfaellig.length)} gefahr={ueberfaellig.length > 0} />
      </dl>

      <h2 className="mt-10 text-xl font-bold">Rechnungen mit offenem Betrag</h2>
      {offen.length === 0 ? (
        <Leerzustand className="mt-3" titel="Nichts offen" text="Alle gestellten Rechnungen sind bezahlt." />
      ) : (
        <div className="mt-3 overflow-x-auto rounded-xl border border-line bg-surface">
          <table className="w-full min-w-[48rem] text-left text-[15px]">
            <caption className="sr-only">Offene Rechnungen nach Fälligkeit</caption>
            <thead className="border-b border-line bg-sand/60 text-sm">
              <tr>
                <th scope="col" className="p-3">Gruppe</th>
                <th scope="col" className="p-3">Rechnung</th>
                <th scope="col" className="p-3">Fällig</th>
                <th scope="col" className="p-3 text-right">Betrag</th>
                <th scope="col" className="p-3 text-right">Bezahlt</th>
                <th scope="col" className="p-3 text-right">Offen</th>
              </tr>
            </thead>
            <tbody>
              {offen.map(({ a, ab }) => (
                <tr key={a.code} className={cn("border-b border-line", ab.stand.ueberfaellig && "bg-danger-soft/60")}>
                  <td className="p-3">
                    <Link href={`/admin/aktionen/${a.code}`} className="font-semibold text-primary hover:underline">{a.gruppenname}</Link>
                    <div className="tabular text-sm text-ink-muted">{a.code}</div>
                  </td>
                  <td className="tabular p-3">{ab.nummer}</td>
                  <td className="tabular whitespace-nowrap p-3">
                    {ab.faelligAm ? tag(ab.faelligAm) : "–"}
                    {ab.stand.ueberfaellig && <div><Badge ton="danger">überfällig</Badge></div>}
                  </td>
                  <td className="tabular p-3 text-right">{euro(ab.stand.betrag)}</td>
                  <td className="tabular p-3 text-right">{ab.stand.bezahlt > 0 ? euro(ab.stand.bezahlt) : "–"}</td>
                  <td className={cn("tabular p-3 text-right font-bold", ab.stand.ueberfaellig && "text-danger")}>{euro(ab.stand.offen)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h2 className="mt-10 text-xl font-bold">Geliefert, noch ohne Rechnung</h2>
      {ohneRechnung.length === 0 ? (
        <Leerzustand className="mt-3" titel="Keine" text="Für alle gelieferten Aktionen ist eine Rechnung gestellt." />
      ) : (
        <Card className="mt-3">
          <ul className="divide-y divide-line">
            {ohneRechnung.map(({ a, status, ab }) => (
              <li key={a.code} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <span>
                  <Link href={`/admin/aktionen/${a.code}`} className="font-semibold text-primary hover:underline">{a.gruppenname}</Link>{" "}
                  <Badge ton={STATUS_TON[status]}>{STATUS_LABEL[status]}</Badge>
                  {a.liefertermin && <span className="text-sm text-ink-muted"> · geliefert {tag(a.liefertermin)}</span>}
                </span>
                <span className="tabular font-semibold">{euro(ab.stand.betrag)} <span className="text-sm font-normal text-ink-muted">vorläufig</span></span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

function Kachel({ label, wert, gefahr }: { label: string; wert: string; gefahr?: boolean }) {
  return (
    <Card className="p-4">
      <dt className="text-sm text-ink-muted">{label}</dt>
      <dd className={cn("tabular mt-1 font-display text-2xl font-bold", gefahr && "text-danger")}>{wert}</dd>
    </Card>
  );
}
