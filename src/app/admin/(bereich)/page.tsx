"use client";

import { RotateCcw, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Betrag } from "@/components/Betrag";
import { Fortschritt } from "@/components/Fortschritt";
import { Badge, Card } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { Fehlerzustand, Leerzustand, Ladezustand } from "@/components/ui/zustaende";
import { Tabelle } from "@/components/ui/tabelle";
import type { AdminDaten } from "@/data/api";
import type { AktionStatus, Bestellposition, Bestellung } from "@/data/types";
import { getProdukt } from "@/data/produkte";
import { AKTION_STATUS, AKTION_TYP_LABEL } from "@/data/types";
import { ANFRAGE_ART_LABEL, ANFRAGE_STATUS_LABEL, anfrageOffen } from "@/lib/anfragen";
import { aktionKennzahlen, aktionStatus, belohnungsKosten, bestellWerte, lieferDatum, STATUS_LABEL, STATUS_TON, wegStand } from "@/lib/berechnungen";
import { BESTAETIGUNG_STUNDEN } from "@/lib/brand";
import { topProdukte as produktRangliste } from "@/lib/kennzahlen";
import { cn, datum, datumZeit, euro, zahl } from "@/lib/utils";
import { apiSenden, useApi } from "@/lib/useApi";
import { useDarf } from "./AdminNutzer";
import { Datenschutz } from "./Datenschutz";

// „In Arbeit“: alles, was noch nicht abgeschlossen oder storniert ist.
const OFFEN: AktionStatus[] = ["vorbereitung", "laufend", "pausiert", "bestellschluss", "eingekauft", "geliefert", "bezahlt"];

export default function AdminPage() {
  const { daten, fehler, laedt, neuLaden } = useApi<AdminDaten>("/api/admin/daten", { intervall: 15_000 });
  const [filter, setFilter] = useState<"alle" | "offen" | AktionStatus>("offen");
  const darfAdmin = useDarf("admin");

  if (!daten) {
    if (laedt) return <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6"><Ladezustand zeilen={5} /></div>;
    return (
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <Fehlerzustand titel="Daten konnten nicht geladen werden" text={fehler?.text} aktion={<Button variant="secondary" onClick={() => neuLaden()}>Erneut versuchen</Button>} />
      </div>
    );
  }
  const { aktionen, bestellungen, kampagnen, kontaktanfragen: anfragen } = daten;
  const offeneAnfragen = anfragen.filter((a) => anfrageOffen(a.status));

  const zeilen = aktionen.map((a) => {
    const k = aktionKennzahlen(a, bestellungen.filter((b) => b.aktionCode === a.code));
    // Kosten der Belohnungen: Kampagnenweg (inkl. Ziel und ggf. Platz 1) oder Mengenbonus
    const weg = wegStand(a, k, kampagnen);
    // Offener Betrag vom Server (Paket 12): gleiche Berechnung wie Rechnung und Dashboard
    const abrechnung = daten.abrechnungen[a.code];
    return { a, k, boni: belohnungsKosten(weg, k.artikel), status: aktionStatus(a), offen: abrechnung?.stand.offen ?? 0, abrechnung };
  });
  const anzahl = new Map<AktionStatus, number>();
  for (const z of zeilen) anzahl.set(z.status, (anzahl.get(z.status) ?? 0) + 1);
  const sichtbar = zeilen.filter((z) => filter === "alle" || (filter === "offen" ? OFFEN.includes(z.status) : z.status === filter));
  const teamName = new Map(daten.team.map((t) => [t.id, t.name]));
  const summe = sichtbar.reduce(
    (s, { k, boni, offen }) => ({
      boni: s.boni + boni,
      offen: s.offen + offen,
      bestellungen: s.bestellungen + k.bestellungen,
      artikel: s.artikel + k.artikel,
      umsatz: s.umsatz + k.umsatz,
      gruppe: s.gruppe + k.gruppenanteil,
      plattform: s.plattform + k.plattform,
    }),
    { boni: 0, offen: 0, bestellungen: 0, artikel: 0, umsatz: 0, gruppe: 0, plattform: 0 },
  );

  // Kennzahlen über alle Aktionen, unabhängig vom Filter
  const gesamt = zeilen.reduce(
    (s, { k }) => ({ gruppe: s.gruppe + k.gruppenanteil, umsatz: s.umsatz + k.umsatz, bestellungen: s.bestellungen + k.bestellungen }),
    { gruppe: 0, umsatz: 0, bestellungen: 0 },
  );
  const oErloes = aktionen.length ? gesamt.gruppe / aktionen.length : 0;
  const oBestellwert = gesamt.bestellungen ? gesamt.umsatz / gesamt.bestellungen : 0;
  // Beliebteste Produkte und Sammel-Link-Anteil aus denselben Berechnungen wie die Seite „Kennzahlen“
  const topProdukte = produktRangliste(aktionen, bestellungen);
  const top = topProdukte[0];
  const linkUmsatz = zeilen.reduce((s, { k }) => s + k.ueberSammellink.umsatz, 0);
  const linkAnteil = gesamt.umsatz ? linkUmsatz / gesamt.umsatz : 0;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12">
      <h1 className="text-3xl font-bold sm:text-4xl">Alle Aktionen</h1>
      <p className="mt-1 text-ink-muted">Übersicht für die Team-Diskussion. Alle Werte live aus den Bestellungen berechnet.</p>

      {/* Kennzahlen */}
      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kachel label="Ø Erlös pro Aktion (Gruppe)" wert={<Betrag wert={oErloes} />} />
        <Kachel label="Ø Bestellwert" wert={<Betrag wert={oBestellwert} />} />
        <Kachel
          label="Top-Produkt"
          wert={top ? top.name.split(",")[0] : "–"}
          unter={top ? `${zahl(top.menge)} Stück bestellt` : "Noch keine Bestellungen"}
        />
        <Kachel label="Umsatzanteil Sammel-Link" wert={`${Math.round(linkAnteil * 100)} %`} unter="der wichtigste Unterschied zum Wettbewerb" />
      </div>

      {/* Pipeline: Filter je Status mit Anzahl */}
      <h2 className="mt-10 text-xl font-bold">Aktionen ({aktionen.length})</h2>
      <div role="group" aria-label="Nach Status filtern" className="mt-3 flex flex-wrap gap-1.5">
        {(["offen", "alle", ...AKTION_STATUS] as const).map((f) => {
          const n = f === "alle" ? zeilen.length : f === "offen" ? zeilen.filter((z) => OFFEN.includes(z.status)).length : (anzahl.get(f) ?? 0);
          if (n === 0 && f !== "alle" && f !== "offen") return null;
          return (
            <button
              key={f}
              type="button"
              aria-pressed={filter === f}
              onClick={() => setFilter(f)}
              className={cn(
                "rounded-full border px-3 py-1.5 text-sm font-semibold",
                filter === f ? "border-ink bg-ink text-white" : "border-line bg-surface text-ink hover:bg-sand/60",
              )}
            >
              {f === "alle" ? "Alle" : f === "offen" ? "In Arbeit" : STATUS_LABEL[f]} <span className="tabular opacity-70">{n}</span>
            </button>
          );
        })}
      </div>
      {aktionen.length === 0 ? (
        <Leerzustand className="mt-3" titel="Noch keine Aktionen" text="Sobald eine Gruppe eine Aktion anlegt, erscheint sie hier." />
      ) : sichtbar.length === 0 ? (
        <Leerzustand className="mt-3" titel="Keine Aktionen in diesem Status" />
      ) : (
        <Tabelle beschriftung="Aktionen mit Status, Bestellschluss, offenem Betrag und Ansprechpartner" className="min-w-[80rem]" rahmenClassName="mt-3">
            <thead className="border-b border-line bg-sand/60 text-sm">
              <tr>
                <th scope="col" className="p-3">Gruppe</th>
                <th scope="col" className="p-3">Kontaktperson</th>
                <th scope="col" className="p-3">Status</th>
                <th scope="col" className="p-3">Bestellschluss</th>
                <th scope="col" className="p-3 text-right">Artikel</th>
                <th scope="col" className="p-3 text-right">Umsatz</th>
                <th scope="col" className="p-3 text-right">Erlös Gruppe</th>
                <th scope="col" className="p-3 text-right">
                  Provision uns<span className="block text-xs font-normal text-ink-muted">nach Kampagne, vor Ware & Logistik</span>
                </th>
                <th scope="col" className="p-3 text-right">
                  Offen<span className="block text-xs font-normal text-ink-muted">an uns, abzügl. Zahlungen</span>
                </th>
                <th scope="col" className="p-3">Ansprechpartner</th>
                <th scope="col" className="w-32 p-3">Ziel</th>
              </tr>
            </thead>
            <tbody>
              {sichtbar.map(({ a, k, boni, status, offen, abrechnung }) => (
                <tr key={a.code} className="border-b border-line hover:bg-sand/30">
                  <td className="p-3">
                    <Link href={`/admin/aktionen/${a.code}`} className="font-semibold text-primary hover:underline">{a.gruppenname}</Link>
                    <div className="text-sm text-ink-muted"><span className="tabular">{a.code}</span> · {AKTION_TYP_LABEL[a.typ]} · {a.teilnehmer.length} TN</div>
                  </td>
                  <td className="p-3 text-sm">
                    {a.kontakt.name || <span className="text-ink-muted">–</span>}
                    {a.kontakt.telefon && <div className="text-ink-muted">{a.kontakt.telefon}</div>}
                  </td>
                  <td className="p-3">
                    <Badge ton={STATUS_TON[status]}>{STATUS_LABEL[status]}</Badge>
                    {a.anonymisiertAm && <div className="mt-1 text-xs text-ink-muted">anonymisiert {datum(a.anonymisiertAm)}</div>}
                  </td>
                  <td className="tabular whitespace-nowrap p-3 text-sm text-ink-muted">
                    {datum(a.endDatum)}
                    {a.verlaengertAm && " (verlängert)"}
                    <br />
                    Lieferung {a.liefertermin ? "" : "~"}
                    {datum(lieferDatum(a))}
                    {!a.lieferadresse && ["laufend", "pausiert", "bestellschluss", "eingekauft"].includes(status) && (
                      <div className="mt-1"><Badge ton="danger">Lieferadresse fehlt</Badge></div>
                    )}
                  </td>
                  <td className="tabular p-3 text-right">{zahl(k.artikel)}</td>
                  <td className="tabular p-3 text-right">{euro(k.umsatz)}</td>
                  <td className="tabular p-3 text-right font-semibold text-money">{euro(k.gruppenanteil)}</td>
                  <td className="tabular p-3 text-right font-semibold">{euro(k.plattform - boni)}</td>
                  <td className="tabular p-3 text-right font-semibold">
                    {offen > 0 ? euro(offen) : "–"}
                    {offen > 0 && (
                      <div className="text-xs font-normal text-ink-muted">
                        {abrechnung?.vorlaeufig ? "vorläufig" : abrechnung?.stand.ueberfaellig ? <Badge ton="danger">überfällig</Badge> : `fällig ${abrechnung?.faelligAm ? datum(`${abrechnung.faelligAm}T12:00:00Z`) : ""}`}
                      </div>
                    )}
                  </td>
                  <td className="p-3 text-sm">{a.ansprechpartnerId ? (teamName.get(a.ansprechpartnerId) ?? "?") : <span className="text-ink-muted">niemand</span>}</td>
                  <td className="p-3">
                    <Fortschritt anteil={k.fortschritt} groesse="sm" label={`Ziel ${a.gruppenname}`} />
                    <div className="tabular mt-1 text-xs text-ink-muted">{Math.round(k.fortschritt * 100)} %</div>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-sand/70 font-bold">
              <tr>
                <th scope="row" className="p-3" colSpan={4}>Summe ({sichtbar.length})</th>
                <td className="tabular p-3 text-right">{zahl(summe.artikel)}</td>
                <td className="tabular p-3 text-right">{euro(summe.umsatz)}</td>
                <td className="tabular p-3 text-right text-money">{euro(summe.gruppe)}</td>
                <td className="tabular p-3 text-right">{euro(summe.plattform - summe.boni)}</td>
                <td className="tabular p-3 text-right">{euro(summe.offen)}</td>
                <td className="p-3" colSpan={2} />
              </tr>
            </tfoot>
          </Tabelle>
      )}
      <p className="mt-3 text-sm text-ink-muted">
        „Provision uns“ = Verkaufspreis minus Anteil der Gruppe minus Kosten der gewählten Belohnungen auf dem Kampagnenweg (während der Sammelphase: Stand heute). Davon gehen noch Wareneinsatz, Verpackung und Versand der Sammellieferung ab – das ist ausdrücklich kein Gewinn.
        „Offen“ = Rechnungsbetrag (vor der Rechnung vorläufig: Umsatz minus Anteil der Gruppe minus Geld-Boni) minus vermerkte Zahlungen; Fälligkeiten unter „Offene Beträge“. Status, Liefertermin, Lieferadresse, Ansprechpartner und Notizen pflegst du auf der Seite der Aktion (Klick auf den Namen); dort auch Packliste und Etiketten. Die Sammel-Einkaufsliste steht unter „Einkauf“.
        Nach „Abgeschlossen“ oder „Storniert“ beginnt die Löschfrist von {daten.loeschfristTage} Tagen.
      </p>

      <div className="mt-10 grid gap-6 lg:grid-cols-2">
        <Card>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-xl font-bold">Beliebteste Produkte</h2>
            <Link href="/admin/kennzahlen" className="text-sm font-semibold text-primary hover:underline">Alle Kennzahlen</Link>
          </div>
          {topProdukte.length === 0 ? (
            <Leerzustand className="mt-4" titel="Noch keine Verkäufe" />
          ) : (
            <ul className="mt-4 space-y-2.5">
              {topProdukte.map((p) => (
                <li key={p.produktId}>
                  <div className="flex justify-between gap-3 text-fliess">
                    <span>{p.name}</span>
                    <span className="tabular shrink-0 font-semibold">{zahl(p.menge)}</span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-sand" aria-hidden>
                    <div className="h-full rounded-full" style={{ width: `${(p.menge / topProdukte[0].menge) * 100}%`, background: p.farbe }} />
                  </div>
                  <p className="tabular mt-1 text-sm text-ink-muted">
                    {Math.round(p.anteilArtikel * 100)} % der Artikel · {euro(p.umsatz)} Umsatz · in {p.aktionen} {p.aktionen === 1 ? "Aktion" : "Aktionen"}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <h2 className="text-xl font-bold">Anfragen</h2>
          {offeneAnfragen.length === 0 ? (
            <Leerzustand className="mt-4" titel="Nichts offen" text="Nachrichten, Rückrufe, Musterpakete und Partner-Anfragen landen hier." />
          ) : (
            <ul className="mt-4 divide-y divide-line">
              {offeneAnfragen.slice(0, 5).map((a) => (
                <li key={a.id} className="py-3">
                  <p className="font-semibold">
                    {a.art === "partner" ? a.daten.firma : a.name} <span className="font-normal text-ink-muted">· {ANFRAGE_ART_LABEL[a.art]}</span>
                  </p>
                  <p className="text-sm text-ink-muted">{ANFRAGE_STATUS_LABEL[a.status]} · {datumZeit(a.datum)}</p>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3">
            <Link href="/admin/anfragen" className="font-semibold text-primary hover:underline">
              Alle Anfragen bearbeiten{offeneAnfragen.length > 0 && ` (${offeneAnfragen.length} offen)`}
            </Link>
          </p>
        </Card>
      </div>

      <BestellAenderungen bestellungen={daten.geaenderteBestellungen} aktionen={aktionen} />
      <Datenschutz fristTage={daten.loeschfristTage} onGeaendert={neuLaden} darfLoeschen={darfAdmin} />
      {darfAdmin && <VerfalleneAufraeumen />}
      {daten.demo && darfAdmin && <DemoZuruecksetzen onFertig={neuLaden} />}
    </div>
  );
}

const positionenText = (positionen: Bestellposition[]) =>
  positionen.map((p) => `${p.menge}× ${getProdukt(p.produktId)?.name ?? p.produktId}`).join(", ");

// Änderungsprotokoll: was Bestellende über ihren Link oder die Kontaktperson im Dashboard geändert, storniert
// oder bestätigt haben (neueste zuerst).
function BestellAenderungen({ bestellungen, aktionen }: { bestellungen: Bestellung[]; aktionen: AdminDaten["aktionen"] }) {
  const eintraege = bestellungen
    .flatMap((b) => b.aenderungen.map((a) => ({ b, a })))
    .sort((x, y) => y.a.zeitpunkt.localeCompare(x.a.zeitpunkt));
  return (
    <Card className="mt-6">
      <h2 className="text-xl font-bold">Änderungen an Bestellungen ({eintraege.length})</h2>
      {eintraege.length === 0 ? (
        <Leerzustand className="mt-4" titel="Keine Änderungen" text="Ändern oder stornieren Bestellende oder die Kontaktperson eine Bestellung, steht es hier." />
      ) : (
        <ul className="mt-4 divide-y divide-line">
          {eintraege.map(({ b, a }) => (
            <li key={`${b.id}-${a.zeitpunkt}`} className="py-3 text-fliess">
              <p className="font-semibold">
                {b.besteller.name} <span className="font-normal text-ink-muted">· {aktionen.find((x) => x.code === b.aktionCode)?.gruppenname ?? b.aktionCode} · {datumZeit(a.zeitpunkt)}</span>{" "}
                <Badge ton={a.art === "storniert" ? "danger" : a.art === "bestaetigt" ? "money" : "warning"}>
                  {a.art === "storniert" ? "storniert" : a.art === "bestaetigt" ? "bestätigt" : "geändert"}
                </Badge>{" "}
                <span className="text-sm font-normal text-ink-muted">{a.von === "kontaktperson" ? "von Kontaktperson" : "von Bestellenden"}</span>
              </p>
              <p className="mt-1 text-sm text-ink-muted">
                Vorher: {positionenText(a.vorher)} ({euro(bestellWerte({ positionen: a.vorher }).umsatz)})
                {a.nachher && a.art !== "bestaetigt" && <><br />Jetzt: {positionenText(a.nachher)} ({euro(bestellWerte({ positionen: a.nachher }).umsatz)})</>}
                {a.verkauftVon && <><br />Zuordnung „Verkauft von“ geändert</>}
                {a.kundeGeaendert && <><br />Name/E-Mail korrigiert</>}
              </p>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

// Unbestätigte Sammel-Link-Bestellungen zählen nie; verfallene (48 h bzw. Bestellschluss) hier endgültig löschen.
function VerfalleneAufraeumen() {
  const [meldung, setMeldung] = useState<string | null>(null);
  const aufraeumen = async () => {
    try {
      const { geloescht } = await apiSenden<{ geloescht: number }>("/api/admin/aufraeumen", "POST");
      setMeldung(geloescht === 1 ? "1 verfallene Bestellung gelöscht." : `${geloescht} verfallene Bestellungen gelöscht.`);
    } catch (e) {
      setMeldung(e instanceof Error ? e.message : "Das hat nicht geklappt.");
    }
  };
  return (
    <div className="mt-10 flex flex-wrap items-center gap-2 rounded-feld border border-dashed border-line p-4" aria-live="polite">
      <span className="text-sm text-ink-muted">Unbestätigte Sammel-Link-Bestellungen verfallen nach {BESTAETIGUNG_STUNDEN} Stunden bzw. mit Bestellschluss.</span>
      <Button size="sm" variant="secondary" onClick={aufraeumen}><Trash2 /> Verfallene löschen</Button>
      {meldung && <span className="text-sm font-semibold text-money">{meldung}</span>}
    </div>
  );
}

function DemoZuruecksetzen({ onFertig }: { onFertig: () => void }) {
  const [frage, setFrage] = useState(false);
  const [meldung, setMeldung] = useState<string | null>(null);
  const zuruecksetzen = async () => {
    try {
      await apiSenden("/api/admin/demo-reset", "POST");
      setMeldung("Demo-Daten wurden zurückgesetzt.");
      onFertig();
    } catch (e) {
      setMeldung(e instanceof Error ? e.message : "Das hat nicht geklappt.");
    }
    setFrage(false);
  };
  return (
    <div className="mt-10 flex flex-wrap items-center gap-2 rounded-feld border border-dashed border-line p-4" aria-live="polite">
      <span className="text-sm text-ink-muted">Demo-Modus (DEMO_DATEN=true):</span>
      {frage ? (
        <>
          <span className="text-sm font-semibold">Alle Aktionen, Bestellungen und Anfragen löschen und Demo neu anlegen?</span>
          <Button size="sm" variant="danger" onClick={zuruecksetzen}>Ja, zurücksetzen</Button>
          <Button size="sm" variant="ghost" onClick={() => setFrage(false)}>Abbrechen</Button>
        </>
      ) : (
        <Button size="sm" variant="secondary" onClick={() => { setMeldung(null); setFrage(true); }}><RotateCcw /> Demo-Daten zurücksetzen</Button>
      )}
      {meldung && <span className="text-sm font-semibold text-money">{meldung}</span>}
    </div>
  );
}

function Kachel({ label, wert, unter }: { label: string; wert: React.ReactNode; unter?: string }) {
  return (
    <Card className="p-5">
      <p className="text-sm text-ink-muted">{label}</p>
      <p className="mt-1 font-display text-3xl font-bold">{wert}</p>
      {unter && <p className="mt-1 text-sm text-ink-muted">{unter}</p>}
    </Card>
  );
}
