"use client";

import { ArrowDown, ArrowUp, Download, Link2, Search, Store } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/form";
import { Badge } from "@/components/ui/misc";
import { Leerzustand } from "@/components/ui/zustaende";
import { getProdukt } from "@/data/produkte";
import type { Aktion, Bestellung } from "@/data/types";
import { bestellWerte } from "@/lib/berechnungen";
import { bestellungenAlsCsv, csvHerunterladen } from "@/lib/csv";
import { cn, datumZeit, euro } from "@/lib/utils";

type Sortierung = "datum" | "besteller" | "teilnehmer" | "betrag";

export function BestellTabelle({ aktion, bestellungen }: { aktion: Aktion; bestellungen: Bestellung[] }) {
  const [sort, setSort] = useState<Sortierung>("datum");
  const [absteigend, setAbsteigend] = useState(true);
  const [quelle, setQuelle] = useState<"alle" | "haustuer" | "sammellink">("alle");
  const [teilnehmer, setTeilnehmer] = useState<string>("alle");
  const [suche, setSuche] = useState("");

  const namen = useMemo(() => new Map(aktion.teilnehmer.map((t) => [t.id, t.name])), [aktion.teilnehmer]);
  const tName = (id: string | null) => (id ? (namen.get(id) ?? "?") : "Direkt");

  const zeilen = useMemo(() => {
    const q = suche.trim().toLowerCase();
    const gefiltert = bestellungen
      .filter((b) => quelle === "alle" || b.quelle === quelle)
      .filter((b) => teilnehmer === "alle" || (teilnehmer === "direkt" ? b.teilnehmerId === null : b.teilnehmerId === teilnehmer))
      .filter((b) => !q || b.besteller.name.toLowerCase().includes(q) || b.besteller.email.toLowerCase().includes(q))
      .map((b) => ({ b, w: bestellWerte(b) }));
    const faktor = absteigend ? -1 : 1;
    gefiltert.sort((x, y) => {
      switch (sort) {
        case "datum": return faktor * x.b.datum.localeCompare(y.b.datum);
        case "besteller": return faktor * x.b.besteller.name.localeCompare(y.b.besteller.name, "de");
        case "teilnehmer": return faktor * tName(x.b.teilnehmerId).localeCompare(tName(y.b.teilnehmerId), "de");
        case "betrag": return faktor * (x.w.gruppenanteil - y.w.gruppenanteil);
      }
    });
    return gefiltert;
  }, [bestellungen, quelle, teilnehmer, suche, sort, absteigend, namen]);

  const sortiere = (s: Sortierung) => {
    if (s === sort) setAbsteigend((a) => !a);
    else {
      setSort(s);
      setAbsteigend(s === "datum" || s === "betrag");
    }
  };

  const exportieren = () =>
    csvHerunterladen(
      `bestellungen-${aktion.code}-${new Date().toISOString().slice(0, 10)}.csv`,
      bestellungenAlsCsv(aktion, zeilen.map((z) => z.b)),
    );

  const Kopf = ({ s, children, rechts }: { s: Sortierung; children: React.ReactNode; rechts?: boolean }) => (
    <th scope="col" aria-sort={sort === s ? (absteigend ? "descending" : "ascending") : "none"} className={cn("p-3", rechts && "text-right")}>
      <button type="button" onClick={() => sortiere(s)} className={cn("inline-flex items-center gap-1 font-semibold hover:text-primary", rechts && "flex-row-reverse")}>
        {children}
        {sort === s && (absteigend ? <ArrowDown className="size-3.5" aria-hidden /> : <ArrowUp className="size-3.5" aria-hidden />)}
      </button>
    </th>
  );

  const gefiltert = quelle !== "alle" || teilnehmer !== "alle" || suche !== "";

  return (
    <div>
      {/* Filter */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_auto]">
        <div className="relative">
          <label htmlFor="suche" className="sr-only">Nach Besteller suchen</label>
          <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-muted" aria-hidden />
          <Input id="suche" placeholder="Name oder E-Mail suchen" value={suche} onChange={(e) => setSuche(e.target.value)} className="pl-10" />
        </div>
        <div>
          <label htmlFor="f-quelle" className="sr-only">Quelle</label>
          <Select id="f-quelle" value={quelle} onChange={(e) => setQuelle(e.target.value as typeof quelle)}>
            <option value="alle">Alle Quellen</option>
            <option value="haustuer">Nur Haustür</option>
            <option value="sammellink">Nur Sammel-Link</option>
          </Select>
        </div>
        <div>
          <label htmlFor="f-tn" className="sr-only">Verkauft von</label>
          <Select id="f-tn" value={teilnehmer} onChange={(e) => setTeilnehmer(e.target.value)}>
            <option value="alle">Alle Verkäufer:innen</option>
            <option value="direkt">Direkt über Sammel-Link</option>
            {[...aktion.teilnehmer].sort((a, b) => a.name.localeCompare(b.name, "de", { numeric: true })).map((t) => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </Select>
        </div>
        <Button variant="secondary" onClick={exportieren} disabled={zeilen.length === 0} className="h-12">
          <Download /> Als CSV exportieren
        </Button>
      </div>

      <p className="mt-4 text-sm text-ink-muted" aria-live="polite">
        {zeilen.length} von {bestellungen.length} Bestellungen
        {gefiltert && (
          <button type="button" className="ml-2 font-semibold text-primary hover:underline" onClick={() => { setQuelle("alle"); setTeilnehmer("alle"); setSuche(""); }}>
            Filter zurücksetzen
          </button>
        )}
      </p>

      {bestellungen.length === 0 ? (
        <Leerzustand
          className="mt-3"
          titel="Noch keine Bestellungen"
          text="Sobald jemand über den Sammel-Link bestellt, erscheint die Bestellung hier – live, ohne Neuladen."
        />
      ) : zeilen.length === 0 ? (
        <Leerzustand className="mt-3" titel="Keine Treffer" text="Für diese Filter gibt es keine Bestellungen." />
      ) : (
        <>
          {/* Mobil: Karten */}
          <ul className="mt-3 space-y-2 md:hidden">
            {zeilen.map(({ b, w }) => (
              <li key={b.id} className="rounded-xl border border-line bg-surface p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-semibold">{b.besteller.name}</p>
                    <p className="text-sm text-ink-muted">{datumZeit(b.datum)} · bei {tName(b.teilnehmerId)}</p>
                  </div>
                  <span className="tabular font-display text-lg font-bold text-money">{euro(w.gruppenanteil)}</span>
                </div>
                <p className="mt-2 text-sm">
                  {b.positionen.map((p) => `${p.menge}× ${getProdukt(p.produktId)?.name}`).join(", ")}
                </p>
                <QuelleBadge q={b.quelle} className="mt-2" />
              </li>
            ))}
          </ul>

          {/* Desktop: Tabelle */}
          <div className="relative mt-3 hidden overflow-x-auto rounded-xl border border-line bg-surface md:block">
            <table className="w-full text-left text-[15px]">
              <caption className="sr-only">Bestellungen, sortierbar</caption>
              <thead className="border-b border-line bg-sand/60 text-sm">
                <tr>
                  <Kopf s="datum">Datum</Kopf>
                  <Kopf s="besteller">Besteller:in</Kopf>
                  <th scope="col" className="p-3 font-semibold">Artikel</th>
                  <Kopf s="teilnehmer">Verkauft von</Kopf>
                  <th scope="col" className="p-3 font-semibold">Quelle</th>
                  <Kopf s="betrag" rechts>Für euch</Kopf>
                </tr>
              </thead>
              <tbody>
                {zeilen.map(({ b, w }) => (
                  <tr key={b.id} className="border-b border-line last:border-0 hover:bg-sand/30">
                    <td className="tabular whitespace-nowrap p-3 text-ink-muted">{datumZeit(b.datum)}</td>
                    <td className="p-3">
                      <div className="font-medium">{b.besteller.name}</div>
                      <div className="text-sm text-ink-muted">{b.besteller.email}</div>
                    </td>
                    <td className="p-3 text-sm">
                      {b.positionen.map((p) => (
                        <div key={p.produktId}>{p.menge}× {getProdukt(p.produktId)?.name}</div>
                      ))}
                    </td>
                    <td className="p-3">{tName(b.teilnehmerId)}</td>
                    <td className="p-3"><QuelleBadge q={b.quelle} /></td>
                    <td className="tabular p-3 text-right font-semibold text-money">{euro(w.gruppenanteil)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}

function QuelleBadge({ q, className }: { q: Bestellung["quelle"]; className?: string }) {
  return q === "sammellink" ? (
    <Badge ton="primary" className={className}><Link2 className="size-3.5" aria-hidden /> Sammel-Link</Badge>
  ) : (
    <Badge className={className}><Store className="size-3.5" aria-hidden /> Haustür</Badge>
  );
}
