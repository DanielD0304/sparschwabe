"use client";

import { RotateCcw, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Betrag } from "@/components/Betrag";
import { Fortschritt } from "@/components/Fortschritt";
import { Badge, Card } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { Fehlerzustand, Leerzustand, Ladezustand } from "@/components/ui/zustaende";
import type { AdminDaten } from "@/data/api";
import type { AktionStatus, Bestellposition, Bestellung } from "@/data/types";
import { getProdukt, PRODUKTE } from "@/data/produkte";
import { AKTION_TYP_LABEL } from "@/data/types";
import { aktionKennzahlen, aktionPhase, bestellWerte, lieferDatum, wegStand, PHASE_LABEL, PHASE_TON } from "@/lib/berechnungen";
import { BESTAETIGUNG_STUNDEN } from "@/lib/brand";
import { datum, datumZeit, euro, zahl } from "@/lib/utils";
import { apiSenden, useApi } from "@/lib/useApi";
import { useDarf } from "./AdminNutzer";
import { Datenschutz } from "./Datenschutz";

export default function AdminPage() {
  const { daten, fehler, laedt, neuLaden } = useApi<AdminDaten>("/api/admin/daten", { intervall: 15_000 });
  const [frage, setFrage] = useState<{ code: string; status: AktionStatus } | null>(null);
  const [aktionsFehler, setAktionsFehler] = useState<string | null>(null);
  const darfTeam = useDarf("team");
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

  // Status setzen, z. B. nach Lieferung und Abrechnung „abgeschlossen“ (mit Rückfrage)
  const statusSetzen = async (code: string, status: AktionStatus) => {
    setAktionsFehler(null);
    try {
      await apiSenden(`/api/admin/aktionen/${code}`, "PATCH", { status });
      setFrage(null);
      await neuLaden();
    } catch (e) {
      setAktionsFehler(e instanceof Error ? e.message : "Das hat nicht geklappt.");
    }
  };

  const zeilen = aktionen.map((a) => {
    const k = aktionKennzahlen(a, bestellungen.filter((b) => b.aktionCode === a.code));
    // Kosten der gewählten Belohnungen auf dem Kampagnenweg (inkl. Ziel und ggf. Platz 1)
    return { a, k, boni: wegStand(a, k, kampagnen)?.kostenUns ?? 0 };
  });
  const summe = zeilen.reduce(
    (s, { k, boni }) => ({
      boni: s.boni + boni,
      bestellungen: s.bestellungen + k.bestellungen,
      artikel: s.artikel + k.artikel,
      umsatz: s.umsatz + k.umsatz,
      gruppe: s.gruppe + k.gruppenanteil,
      plattform: s.plattform + k.plattform,
    }),
    { boni: 0, bestellungen: 0, artikel: 0, umsatz: 0, gruppe: 0, plattform: 0 },
  );

  const oErloes = aktionen.length ? summe.gruppe / aktionen.length : 0;
  const oBestellwert = summe.bestellungen ? summe.umsatz / summe.bestellungen : 0;
  const mengen = new Map<string, number>();
  let linkUmsatz = 0;
  for (const b of bestellungen) {
    for (const p of b.positionen) mengen.set(p.produktId, (mengen.get(p.produktId) ?? 0) + p.menge);
    if (b.quelle === "sammellink") linkUmsatz += bestellWerte(b).umsatz;
  }
  const topProdukte = PRODUKTE.map((p) => ({ p, menge: mengen.get(p.id) ?? 0 }))
    .filter((x) => x.menge > 0)
    .sort((a, b) => b.menge - a.menge);
  const top = topProdukte[0];
  const linkAnteil = summe.umsatz ? linkUmsatz / summe.umsatz : 0;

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
          wert={top ? top.p.name.split(",")[0] : "–"}
          unter={top ? `${zahl(top.menge)} Stück bestellt` : "Noch keine Bestellungen"}
        />
        <Kachel label="Umsatzanteil Sammel-Link" wert={`${Math.round(linkAnteil * 100)} %`} unter="der wichtigste Unterschied zum Wettbewerb" />
      </div>

      {/* Tabelle */}
      <h2 className="mt-10 text-xl font-bold">Aktionen ({aktionen.length})</h2>
      {aktionen.length === 0 ? (
        <Leerzustand className="mt-3" titel="Noch keine Aktionen" text="Sobald eine Gruppe eine Aktion anlegt, erscheint sie hier." />
      ) : (
        <div className="relative mt-3 overflow-x-auto rounded-xl border border-line bg-surface">
          {aktionsFehler && <p role="alert" className="m-3 rounded-xl bg-danger-soft p-3 text-sm font-medium text-danger">{aktionsFehler}</p>}
          <table className="w-full min-w-[74rem] text-left text-[15px]">
            <caption className="sr-only">Alle Aktionen mit Erlös und Provision</caption>
            <thead className="border-b border-line bg-sand/60 text-sm">
              <tr>
                <th scope="col" className="p-3">Aktion</th>
                <th scope="col" className="p-3">Status</th>
                <th scope="col" className="p-3">Bestellschluss</th>
                <th scope="col" className="p-3 text-right">Bestell.</th>
                <th scope="col" className="p-3 text-right">Artikel</th>
                <th scope="col" className="p-3 text-right">Umsatz</th>
                <th scope="col" className="p-3 text-right">Erlös Gruppe</th>
                <th scope="col" className="p-3 text-right">
                  Kampagne<span className="block text-xs font-normal text-ink-muted">gewählte Belohnungen</span>
                </th>
                <th scope="col" className="p-3 text-right">
                  Provision uns<span className="block text-xs font-normal text-ink-muted">nach Kampagne, vor Ware & Logistik</span>
                </th>
                <th scope="col" className="w-40 p-3">Ziel</th>
                <th scope="col" className="p-3"><span className="sr-only">Aktionen</span></th>
              </tr>
            </thead>
            <tbody>
              {zeilen.map(({ a, k, boni }) => (
                <tr key={a.code} className="border-b border-line hover:bg-sand/30">
                  <td className="p-3">
                    <Link href={a.verwaltungsToken ? `/aktion/${a.code}?k=${encodeURIComponent(a.verwaltungsToken)}` : `/aktion/${a.code}`} className="font-semibold text-primary hover:underline">{a.gruppenname}</Link>
                    <div className="text-sm text-ink-muted"><span className="tabular">{a.code}</span> · {AKTION_TYP_LABEL[a.typ]} · {a.teilnehmer.length} TN</div>
                  </td>
                  <td className="p-3">
                    <Badge ton={PHASE_TON[aktionPhase(a)]}>{PHASE_LABEL[aktionPhase(a)]}</Badge>
                    {a.anonymisiertAm && <div className="mt-1 text-xs text-ink-muted">anonymisiert {datum(a.anonymisiertAm)}</div>}
                  </td>
                  <td className="tabular whitespace-nowrap p-3 text-sm text-ink-muted">Schluss {datum(a.endDatum)}<br />Lieferung ~{datum(lieferDatum(a))}</td>
                  <td className="tabular p-3 text-right">{zahl(k.bestellungen)}</td>
                  <td className="tabular p-3 text-right">{zahl(k.artikel)}</td>
                  <td className="tabular p-3 text-right">{euro(k.umsatz)}</td>
                  <td className="tabular p-3 text-right font-semibold text-money">{euro(k.gruppenanteil)}</td>
                  <td className="tabular p-3 text-right text-primary">{boni > 0 ? `− ${euro(boni)}` : "–"}</td>
                  <td className="tabular p-3 text-right font-semibold">{euro(k.plattform - boni)}</td>
                  <td className="p-3">
                    <Fortschritt anteil={k.fortschritt} groesse="sm" label={`Ziel ${a.gruppenname}`} />
                    <div className="tabular mt-1 text-xs text-ink-muted">{Math.round(k.fortschritt * 100)} % von {euro(a.zielbetrag)}</div>
                  </td>
                  <td className="p-3">
                    {frage?.code === a.code ? (
                      <div className="flex flex-col gap-1">
                        <span className="text-xs font-semibold">{frage.status === "abgeschlossen" ? "Geliefert & abgerechnet?" : "Wieder öffnen?"}</span>
                        <div className="flex gap-1">
                          <Button size="sm" variant={frage.status === "abgeschlossen" ? "money" : "secondary"} onClick={() => statusSetzen(a.code, frage.status)}>Ja</Button>
                          <Button size="sm" variant="ghost" onClick={() => setFrage(null)}>Nein</Button>
                        </div>
                      </div>
                    ) : a.anonymisiertAm || !darfTeam ? null : a.status === "abgeschlossen" ? (
                      <Button size="sm" variant="ghost" onClick={() => setFrage({ code: a.code, status: "laufend" })}>Wieder öffnen</Button>
                    ) : (
                      <Button size="sm" variant="secondary" onClick={() => setFrage({ code: a.code, status: "abgeschlossen" })}>Abschließen</Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-sand/70 font-bold">
              <tr>
                <th scope="row" className="p-3" colSpan={3}>Summe</th>
                <td className="tabular p-3 text-right">{zahl(summe.bestellungen)}</td>
                <td className="tabular p-3 text-right">{zahl(summe.artikel)}</td>
                <td className="tabular p-3 text-right">{euro(summe.umsatz)}</td>
                <td className="tabular p-3 text-right text-money">{euro(summe.gruppe)}</td>
                <td className="tabular p-3 text-right text-primary">{summe.boni > 0 ? `− ${euro(summe.boni)}` : "–"}</td>
                <td className="tabular p-3 text-right">{euro(summe.plattform - summe.boni)}</td>
                <td className="p-3" />
                <td className="p-3" />
              </tr>
            </tfoot>
          </table>
        </div>
      )}
      <p className="mt-3 text-sm text-ink-muted">
        „Provision uns“ = Verkaufspreis minus Anteil der Gruppe minus Kosten der gewählten Belohnungen auf dem Kampagnenweg (während der Sammelphase: Stand heute). Davon gehen noch Wareneinsatz, Verpackung und Versand der Sammellieferung ab – das ist ausdrücklich kein Gewinn.
        „Abschließen“, sobald geliefert und abgerechnet ist: Danach sind keine Bestellungen und keine Kampagnen-Wahlen mehr möglich, und die Löschfrist von {daten.loeschfristTage} Tagen beginnt.
      </p>

      <div className="mt-10 grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="text-xl font-bold">Verkäufe nach Produkt</h2>
          {topProdukte.length === 0 ? (
            <Leerzustand className="mt-4" titel="Noch keine Verkäufe" />
          ) : (
            <ul className="mt-4 space-y-2.5">
              {topProdukte.map(({ p, menge }) => (
                <li key={p.id}>
                  <div className="flex justify-between text-[15px]"><span>{p.name}</span><span className="tabular font-semibold">{zahl(menge)}</span></div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-sand" aria-hidden>
                    <div className="h-full rounded-full" style={{ width: `${(menge / topProdukte[0].menge) * 100}%`, background: p.farbe }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <h2 className="text-xl font-bold">Kontaktanfragen ({anfragen.length})</h2>
          {anfragen.length === 0 ? (
            <Leerzustand className="mt-4" titel="Keine Anfragen" text="Anfragen aus dem Kontaktformular landen hier." />
          ) : (
            <ul className="mt-4 divide-y divide-line">
              {anfragen.map((a) => (
                <li key={a.id} className="py-3">
                  <p className="font-semibold">{a.name} <span className="font-normal text-ink-muted">· {a.gruppe || "ohne Gruppe"}</span></p>
                  <p className="text-sm text-ink-muted">{a.email} · {datumZeit(a.datum)}</p>
                  <p className="mt-1 text-[15px]">{a.nachricht}</p>
                </li>
              ))}
            </ul>
          )}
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
            <li key={`${b.id}-${a.zeitpunkt}`} className="py-3 text-[15px]">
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
    <div className="mt-10 flex flex-wrap items-center gap-2 rounded-xl border border-dashed border-line p-4" aria-live="polite">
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
    <div className="mt-10 flex flex-wrap items-center gap-2 rounded-xl border border-dashed border-line p-4" aria-live="polite">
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
