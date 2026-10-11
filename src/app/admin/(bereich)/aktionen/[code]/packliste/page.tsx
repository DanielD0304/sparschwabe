"use client";

import { ArrowLeft, Download, Printer } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Fehlerzustand, Leerzustand, Ladezustand } from "@/components/ui/zustaende";
import { Hinweis } from "@/components/ui/hinweis";
import type { AdminAktionDaten } from "@/data/api";
import type { Aktion } from "@/data/types";
import { aktionStatus, lieferDatum, packliste, STATUS_LABEL, type MengenZeile, type PackBlock } from "@/lib/berechnungen";
import { csvHerunterladen, etikettenAlsCsv } from "@/lib/csv";
import { adresseZeilen } from "@/lib/lieferadresse";
import { useApi } from "@/lib/useApi";
import { useSeitentitel } from "@/lib/useSeitentitel";
import { cn, datum, datumZeit, euro, zahl } from "@/lib/utils";

// Packliste einer Aktion (Paket 11), gedacht zum Ausdrucken auf A4: Kopf mit Lieferangaben, Gesamtmengen,
// je Teilnehmer ein Block (eine Tüte), danach die Sammel-Link-Bestellungen ohne Zuordnung.
// Optional je Tüte eine Beilage auf eigener Seite mit den einzelnen Bestellungen und dem zu kassierenden Betrag.
export default function PacklistePage() {
  const { code } = useParams<{ code: string }>();
  const { daten, fehler, laedt } = useApi<AdminAktionDaten>(`/api/admin/aktionen/${code}`);
  const [beilagen, setBeilagen] = useState(false);
  useSeitentitel(daten ? `Packliste ${daten.aktion.gruppenname}` : undefined);

  if (!daten) {
    if (laedt) return <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6"><Ladezustand zeilen={5} /></div>;
    return (
      <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
        <Fehlerzustand titel="Packliste konnte nicht geladen werden" text={fehler?.text} aktion={<Button asChild variant="secondary"><Link href="/admin">Zur Übersicht</Link></Button>} />
      </div>
    );
  }

  const { aktion } = daten;
  const liste = packliste(aktion, daten.bestellungen);
  const status = aktionStatus(aktion);
  const ansprechpartner = daten.team.find((t) => t.id === aktion.ansprechpartnerId)?.name;
  const tueten = [...liste.teilnehmer, ...(liste.ohneZuordnung ? [liste.ohneZuordnung] : [])];
  const stand = new Date().toISOString();

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 print:max-w-none print:p-0">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link href={`/admin/aktionen/${aktion.code}`} className="inline-flex items-center gap-1 text-sm font-semibold text-ink-muted hover:text-primary">
          <ArrowLeft className="size-4" aria-hidden /> {aktion.gruppenname}
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <label className="mr-2 flex items-center gap-2 text-fliess">
            <input type="checkbox" className="size-4 accent-[var(--color-primary)]" checked={beilagen} onChange={(e) => setBeilagen(e.target.checked)} />
            Beilage je Tüte mitdrucken
          </label>
          <Button variant="secondary" disabled={tueten.length === 0} onClick={() => csvHerunterladen(`etiketten-${aktion.code}.csv`, etikettenAlsCsv(aktion, liste))}>
            <Download /> Etiketten (CSV)
          </Button>
          <Button onClick={() => window.print()}><Printer /> Drucken</Button>
        </div>
      </div>
      {(status === "vorbereitung" || status === "laufend" || status === "pausiert") && (
        <Hinweis ton="warnung" className="mt-4 print:hidden">
          Der Bestellschluss ist noch nicht erreicht ({STATUS_LABEL[status]}). Die Packliste zeigt den Stand von jetzt und kann sich noch ändern.
        </Hinweis>
      )}

      {/* Kopf */}
      <header className="druck-block mt-6 border-b-2 border-ink pb-4 print:mt-0">
        <p className="text-sm font-semibold uppercase tracking-wider text-ink-muted">Packliste · Stand {datumZeit(stand)}</p>
        <h1 className="mt-1 text-3xl font-bold print:text-2xl">{aktion.gruppenname} <span className="tabular text-ink-muted">{aktion.code}</span></h1>
        <dl className="mt-4 grid gap-x-6 gap-y-3 text-fliess sm:grid-cols-2 print:grid-cols-2 print:text-[10.5pt]">
          <Angabe titel="Lieferung an">
            <p className="font-semibold">{aktion.kontakt.name || "–"}</p>
            {aktion.lieferadresse ? (
              adresseZeilen(aktion.lieferadresse).map((z) => <p key={z}>{z}</p>)
            ) : (
              <p className="font-semibold text-danger">Lieferadresse fehlt noch</p>
            )}
            {aktion.kontakt.telefon && <p className="text-ink-muted">Tel. {aktion.kontakt.telefon}</p>}
          </Angabe>
          <div className="space-y-3">
            <Angabe titel="Liefertermin">
              <p className="font-semibold">{aktion.liefertermin ? datum(lieferDatum(aktion)) : `noch offen (geschätzt ~${datum(lieferDatum(aktion))})`}</p>
            </Angabe>
            <Angabe titel="Bestellschluss · Status">
              <p>{datum(aktion.endDatum)} · {STATUS_LABEL[status]}</p>
            </Angabe>
            {ansprechpartner && (
              <Angabe titel="Ansprechpartner im Team">
                <p>{ansprechpartner}</p>
              </Angabe>
            )}
          </div>
        </dl>
        <p className="mt-4 font-semibold">
          {zahl(liste.artikel)} Artikel · {tueten.length} {tueten.length === 1 ? "Tüte" : "Tüten"}
          {liste.ohneZuordnung && " (inkl. Sammel-Link ohne Zuordnung)"}
        </p>
      </header>

      {tueten.length === 0 ? (
        <Leerzustand className="mt-6" titel="Nichts zu packen" text="Diese Aktion hat keine bestätigten Bestellungen." />
      ) : (
        <>
          <section className="druck-block mt-6" aria-labelledby="pack-gesamt">
            <h2 id="pack-gesamt" className="text-xl font-bold print:text-[13pt]">Gesamt</h2>
            <MengenTabelle zeilen={liste.summe} artikel={liste.artikel} />
          </section>

          <section className="mt-6" aria-labelledby="pack-tueten">
            <h2 id="pack-tueten" className="text-xl font-bold print:text-[13pt]">Je Tüte</h2>
            <div className="mt-2 grid gap-4 sm:grid-cols-2 print:grid-cols-2 print:gap-3">
              {tueten.map((b) => (
                <TueteBlock key={b.teilnehmerId ?? "ohne"} block={b} code={aktion.code} />
              ))}
            </div>
          </section>

          {beilagen && tueten.map((b) => <Beilage key={`beilage-${b.teilnehmerId ?? "ohne"}`} aktion={aktion} block={b} />)}
        </>
      )}
    </div>
  );
}

function Angabe({ titel, children }: { titel: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs font-semibold uppercase tracking-wider text-ink-muted">{titel}</dt>
      <dd className="mt-0.5">{children}</dd>
    </div>
  );
}

// Produkte mit Menge und Abhak-Kästchen.
function MengenTabelle({ zeilen, artikel, klein }: { zeilen: MengenZeile[]; artikel: number; klein?: boolean }) {
  return (
    <table className={cn("mt-2 w-full text-left", klein ? "text-sm print:text-[9.5pt]" : "text-fliess print:text-[10pt]")}>
      <thead className="sr-only">
        <tr><th scope="col">Produkt</th><th scope="col">Menge</th><th scope="col">Gepackt</th></tr>
      </thead>
      <tbody>
        {zeilen.map((z) => (
          <tr key={z.produkt.id} className="border-b border-line">
            <td className="py-1.5 pr-2">{z.produkt.name}</td>
            <td className="tabular w-12 py-1.5 text-right font-bold">{z.menge}×</td>
            <td className="w-8 py-1.5 text-right"><span className="ml-auto block size-4 border border-ink" aria-hidden /></td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr>
          <th scope="row" className="py-1.5 pr-2 text-left font-semibold">Artikel</th>
          <td className="tabular py-1.5 text-right font-bold">{zahl(artikel)}</td>
          <td />
        </tr>
      </tfoot>
    </table>
  );
}

function TueteBlock({ block, code }: { block: PackBlock; code: string }) {
  const ohne = block.teilnehmerId === null;
  return (
    <div className={cn("druck-block rounded-feld border border-line bg-surface p-4 print:rounded-none print:border-ink print:p-2.5", ohne && "border-dashed")}>
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-lg font-bold print:text-[11.5pt]">{block.name}</h3>
        <span className="tabular shrink-0 text-sm text-ink-muted">{code} · {zahl(block.artikel)} Artikel</span>
      </div>
      {ohne && <p className="text-sm text-ink-muted">Übergibt die Kontaktperson. Bestellende:</p>}
      <MengenTabelle zeilen={block.positionen} artikel={block.artikel} klein />
      {ohne && (
        <ul className="mt-2 space-y-1 text-sm print:text-[9pt]">
          {block.bestellungen.map((b) => (
            <li key={b.id}>
              <strong>{b.besteller}</strong>: {b.positionen.map((p) => `${p.menge}× ${p.produkt.name}`).join(", ")}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// Beilage für die Tüte: welche Bestellung an wen, was zu kassieren ist (bar bei Übergabe).
function Beilage({ aktion, block }: { aktion: Aktion; block: PackBlock }) {
  const summe = block.bestellungen.reduce((s, b) => s + b.betrag, 0);
  return (
    <section className="druck-seite mt-10 rounded-feld border border-line bg-surface p-6 print:mt-0 print:rounded-none print:border-0 print:p-0">
      <p className="text-sm font-semibold uppercase tracking-wider text-ink-muted">{aktion.gruppenname} · {aktion.code}</p>
      <h2 className="mt-1 text-2xl font-bold">{block.teilnehmerId ? `Für ${block.name}` : "Sammel-Link-Bestellungen (Kontaktperson)"}</h2>
      <p className="mt-1 text-fliess">
        In dieser Tüte: {zahl(block.artikel)} Artikel aus {block.bestellungen.length} {block.bestellungen.length === 1 ? "Bestellung" : "Bestellungen"}.
        Bitte bring die Ware vorbei und kassiere bar bei der Übergabe.
      </p>
      <table className="mt-4 w-full text-left text-fliess print:text-[10pt]">
        <thead className="border-b-2 border-ink text-sm">
          <tr>
            <th scope="col" className="py-1.5 pr-2">Für</th>
            <th scope="col" className="py-1.5 pr-2">Ware</th>
            <th scope="col" className="py-1.5 text-right">Kassieren</th>
            <th scope="col" className="w-20 py-1.5 text-right">Erledigt</th>
          </tr>
        </thead>
        <tbody>
          {block.bestellungen.map((b) => (
            <tr key={b.id} className="border-b border-line align-top">
              <td className="py-2 pr-2 font-semibold">{b.besteller}</td>
              <td className="py-2 pr-2">{b.positionen.map((p) => <div key={p.produkt.id}>{p.menge}× {p.produkt.name}</div>)}</td>
              <td className="tabular py-2 text-right font-semibold">{euro(b.betrag)}</td>
              <td className="py-2 text-right"><span className="ml-auto block size-4 border border-ink" aria-hidden /></td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="font-bold">
            <th scope="row" colSpan={2} className="py-2 pr-2 text-left">Zusammen</th>
            <td className="tabular py-2 text-right">{euro(summe)}</td>
            <td />
          </tr>
        </tfoot>
      </table>
      <p className="mt-4 text-sm text-ink-muted">Das kassierte Geld gibst du an {aktion.kontakt.name || "eure Kontaktperson"} weiter.</p>
    </section>
  );
}
