"use client";

import { Download } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Feld, Input, Select } from "@/components/ui/form";
import { Badge, Card } from "@/components/ui/misc";
import { Fehlerzustand, Leerzustand, Ladezustand } from "@/components/ui/zustaende";
import { AKTION_TYP_LABEL, SPUR_LABEL, SPUREN, type AktionTyp } from "@/data/types";
import { STATUS_LABEL, STATUS_TON } from "@/lib/berechnungen";
import { csvHerunterladen, kennzahlenAlsCsv } from "@/lib/csv";
import { type KennzahlenDaten, produktName } from "@/lib/kennzahlen";
import { useApi } from "@/lib/useApi";
import { useSeitentitel } from "@/lib/useSeitentitel";
import { cn, datum, euro, zahl } from "@/lib/utils";

// Abzüge mit echtem Minuszeichen, 0 € als Strich
const abzug = (n: number) => (n > 0 ? `−${euro(n)}` : "–");
const prozent = (n: number) => `${zahl(Math.round(n * 1000) / 10)} %`;
const MONAT = new Intl.DateTimeFormat("de-DE", { month: "long", year: "numeric", timeZone: "UTC" });
const monatText = (m: string) => MONAT.format(new Date(`${m}-15T12:00:00Z`));

// Kennzahlen (Paket 15): alles rechnet der Server (/api/admin/kennzahlen) aus den bestehenden Berechnungen.
// Einkaufspreise und Pauschalen sind Annahmen und nur hier sichtbar.
export default function KennzahlenPage() {
  const [von, setVon] = useState("");
  const [bis, setBis] = useState("");
  const [typ, setTyp] = useState<AktionTyp | "alle">("alle");
  useSeitentitel("Kennzahlen");
  const query = new URLSearchParams({ ...(von && { von }), ...(bis && { bis }), typ }).toString();
  const { daten, fehler, laedt, neuLaden } = useApi<KennzahlenDaten>(`/api/admin/kennzahlen?${query}`);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12">
      <h1 className="text-3xl font-bold sm:text-4xl">Kennzahlen</h1>
      <p className="mt-1 text-ink-muted">
        Was über das Geschäft entscheidet – allen voran die verkauften Artikel je Person. Grundlage sind die Aktionen, die im Zeitraum starten.
      </p>

      <Card className="mt-6">
        <div className="flex flex-wrap items-end gap-3">
          <Feld id="kennzahlen-von" label="Start ab">
            <Input type="date" className="w-44" value={von} max={bis || undefined} onChange={(e) => setVon(e.target.value)} />
          </Feld>
          <Feld id="kennzahlen-bis" label="Start bis">
            <Input type="date" className="w-44" value={bis} min={von || undefined} onChange={(e) => setBis(e.target.value)} />
          </Feld>
          <Feld id="kennzahlen-typ" label="Aktionstyp">
            <Select className="w-52" value={typ} onChange={(e) => setTyp(e.target.value as AktionTyp | "alle")}>
              <option value="alle">Alle Typen</option>
              {(Object.keys(AKTION_TYP_LABEL) as AktionTyp[]).map((t) => (
                <option key={t} value={t}>{AKTION_TYP_LABEL[t]}</option>
              ))}
            </Select>
          </Feld>
          {(von || bis || typ !== "alle") && (
            <Button variant="ghost" className="h-12" onClick={() => { setVon(""); setBis(""); setTyp("alle"); }}>Filter zurücksetzen</Button>
          )}
          <Button
            variant="secondary"
            className="h-12 sm:ml-auto"
            disabled={!daten}
            onClick={() => daten && csvHerunterladen(`kennzahlen-${daten.stand.slice(0, 10)}.csv`, kennzahlenAlsCsv(daten))}
          >
            <Download /> CSV
          </Button>
        </div>
      </Card>

      {!daten ? (
        laedt ? (
          <div className="mt-6"><Ladezustand zeilen={5} /></div>
        ) : (
          <Fehlerzustand className="mt-6" titel="Kennzahlen konnten nicht geladen werden" text={fehler?.text} aktion={<Button variant="secondary" onClick={() => neuLaden()}>Erneut versuchen</Button>} />
        )
      ) : (
        <Inhalt d={daten} />
      )}
    </div>
  );
}

function Inhalt({ d }: { d: KennzahlenDaten }) {
  if (d.anzahl.gesamt === 0 && d.monate.every((m) => !m.abgeschlossen && !m.storniert)) {
    return <Leerzustand className="mt-6" titel="Keine Aktionen im Zeitraum" text="Wähle einen anderen Zeitraum oder Aktionstyp." />;
  }
  const keineAuswertung = d.anzahl.ausgewertet === 0;
  return (
    <>
      <h2 className="mt-10 text-xl font-bold">Verkauf</h2>
      <dl className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kachel
          label="Artikel je teilnehmender Person"
          wert={keineAuswertung ? "–" : zahl(d.artikelJePerson.durchschnitt)}
          unter={keineAuswertung ? "noch keine Aktion nach Bestellschluss" : `Median ${zahl(d.artikelJePerson.median)} · ${zahl(d.artikelJePerson.personen)} Personen`}
          betont
        />
        <Kachel
          label="Artikel je Aktion"
          wert={keineAuswertung ? "–" : zahl(d.artikelJeAktion.durchschnitt)}
          unter={keineAuswertung ? undefined : `Median ${zahl(d.artikelJeAktion.median)}`}
        />
        <Kachel
          label="Umwandlung"
          wert={keineAuswertung || !d.umwandlung.teilnehmer ? "–" : prozent(d.umwandlung.anteil)}
          unter={`${zahl(d.umwandlung.mitBestellung)} von ${zahl(d.umwandlung.teilnehmer)} Eingetragenen mit Bestellung`}
        />
        <Kachel
          label="Anteil Sammel-Link"
          wert={prozent(d.sammellink.anteilUmsatz)}
          unter={`vom Umsatz · ${prozent(d.sammellink.anteilBestellungen)} der Bestellungen (${zahl(d.sammellink.bestellungen)} von ${zahl(d.sammellink.bestellungenGesamt)})`}
        />
      </dl>
      <p className="mt-2 text-sm text-ink-muted">
        Artikel je Aktion und je Person sowie die Umwandlung zählen nur Aktionen nach Bestellschluss ({d.anzahl.ausgewertet} von {d.anzahl.gesamt}, ohne Storno).
        Bestellungen über den Sammel-Link ohne „Verkauft von“ zählen bei keiner Person. Anteil Sammel-Link: alle nicht stornierten Aktionen.
      </p>

      <h2 className="mt-10 text-xl font-bold">Geld</h2>
      <dl className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Kachel label="Umsatz" wert={euro(d.geld.umsatz)} unter="zahlen die Bestellenden" />
        <Kachel label="Gruppenanteil" wert={euro(d.geld.gruppenanteil)} unter="bleibt bei den Gruppen" />
        <Kachel label="Rechnungsbeträge" wert={euro(d.geld.rechnungsbetraege)} unter="an uns, vor der Rechnung vorläufig" />
        <Kachel label="Offen" wert={euro(d.geld.offen)} unter={`bezahlt ${euro(d.geld.bezahlt)}`} gefahr={d.geld.offen > 0} />
        <Kachel label="Deckungsbeitrag" wert={euro(d.deckungsbeitrag.summe)} unter={`Ø ${euro(d.deckungsbeitrag.jeAktion)} je Aktion nach Bestellschluss`} annahme />
      </dl>

      <Monate d={d} />
      <Aktionen d={d} />
      <Kampagnen d={d} />
      <Produkte d={d} />

      <Card className="mt-10 border-dashed">
        <h2 className="flex flex-wrap items-center gap-2 text-xl font-bold">Annahmen für den Deckungsbeitrag <Badge ton="warning">keine echten Werte</Badge></h2>
        <p className="mt-2 text-[15px]">
          Deckungsbeitrag = Rechnungsbetrag netto (vor Gutschriften) − Einkauf − Kosten des Kampagnenwegs (alle gewählten Belohnungen inkl. Geld-Boni, Ziel und Platz 1)
          − Packen ({euro(d.annahmen.packenJeArtikel)} je Artikel) − Betreuung ({euro(d.annahmen.betreuungJeAktion)} je Aktion).
        </p>
        <p className="mt-2 text-sm text-ink-muted">
          Einkaufspreise und Pauschalen stehen in <code>src/server/kalkulation.ts</code> und erscheinen nur im internen Bereich.
          Bei laufenden Aktionen und vor der Rechnung sind alle Werte vorläufig (Stand heute).
        </p>
        {d.annahmen.ohneEinkaufspreis.length > 0 && (
          <p className="mt-2 text-sm font-semibold text-danger">Ohne Einkaufspreis (zählt mit 0 €): {d.annahmen.ohneEinkaufspreis.map(produktName).join(", ")}</p>
        )}
      </Card>
    </>
  );
}

function Monate({ d }: { d: KennzahlenDaten }) {
  const max = Math.max(1, ...d.monate.map((m) => Math.max(m.gestartet, m.abgeschlossen, m.storniert)));
  return (
    <section aria-labelledby="kennzahlen-monate">
      <h2 id="kennzahlen-monate" className="mt-10 text-xl font-bold">Aktionen je Monat</h2>
      {d.monate.length === 0 ? (
        <Leerzustand className="mt-3" titel="Keine Daten" />
      ) : (
        <div className="mt-3 overflow-x-auto rounded-xl border border-line bg-surface">
          <table className="w-full min-w-[36rem] text-left text-[15px]">
            <caption className="sr-only">Gestartete, abgeschlossene und stornierte Aktionen je Monat</caption>
            <thead className="border-b border-line bg-sand/60 text-sm">
              <tr>
                <th scope="col" className="p-3">Monat</th>
                <th scope="col" className="p-3 text-right">Gestartet</th>
                <th scope="col" className="p-3 text-right">Abgeschlossen</th>
                <th scope="col" className="p-3 text-right">Storniert</th>
                <th scope="col" className="w-1/3 p-3"><span className="sr-only">Balken</span></th>
              </tr>
            </thead>
            <tbody>
              {d.monate.map((m) => (
                <tr key={m.monat} className="border-b border-line last:border-0">
                  <th scope="row" className="p-3 font-normal">{monatText(m.monat)}</th>
                  <td className="tabular p-3 text-right">{m.gestartet || "–"}</td>
                  <td className="tabular p-3 text-right">{m.abgeschlossen || "–"}</td>
                  <td className={cn("tabular p-3 text-right", m.storniert > 0 && "text-danger")}>{m.storniert || "–"}</td>
                  <td className="p-3" aria-hidden>
                    <div className="flex flex-col gap-1">
                      <div className="h-1.5 rounded-full bg-primary" style={{ width: `${(m.gestartet / max) * 100}%` }} />
                      <div className="h-1.5 rounded-full bg-money" style={{ width: `${(m.abgeschlossen / max) * 100}%` }} />
                      {m.storniert > 0 && <div className="h-1.5 rounded-full bg-danger" style={{ width: `${(m.storniert / max) * 100}%` }} />}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-2 text-sm text-ink-muted">Gestartet nach Startdatum, abgeschlossen und storniert nach dem Tag des Statuswechsels. Balken: blau gestartet, grün abgeschlossen, rot storniert.</p>
    </section>
  );
}

function Aktionen({ d }: { d: KennzahlenDaten }) {
  const liste = d.aktionen;
  if (liste.length === 0) return null;
  return (
    <section aria-labelledby="kennzahlen-aktionen">
      <h2 id="kennzahlen-aktionen" className="mt-10 flex flex-wrap items-center gap-2 text-xl font-bold">
        Deckungsbeitrag je Aktion <Badge ton="warning">Annahmen</Badge>
      </h2>
      <div className="relative mt-3 overflow-x-auto rounded-xl border border-line bg-surface">
        <table className="w-full min-w-[78rem] text-left text-[15px]">
          <caption className="sr-only">Kennzahlen und Deckungsbeitrag je Aktion</caption>
          <thead className="border-b border-line bg-sand/60 text-sm">
            <tr>
              <th scope="col" className="p-3">Gruppe</th>
              <th scope="col" className="p-3">Status</th>
              <th scope="col" className="p-3 text-right">Artikel</th>
              <th scope="col" className="p-3 text-right">je Person</th>
              <th scope="col" className="p-3 text-right">Umwandlung</th>
              <th scope="col" className="p-3 text-right">Umsatz</th>
              <th scope="col" className="p-3 text-right">Rechnung netto</th>
              <th scope="col" className="p-3 text-right">Einkauf</th>
              <th scope="col" className="p-3 text-right">Kampagnenweg</th>
              <th scope="col" className="p-3 text-right">Pauschalen</th>
              <th scope="col" className="p-3 text-right">Deckungsbeitrag</th>
              <th scope="col" className="p-3 text-right">Offen</th>
            </tr>
          </thead>
          <tbody>
            {liste.map((a) => (
              <tr key={a.code} className={cn("border-b border-line hover:bg-sand/30", a.status === "storniert" && "text-ink-muted")}>
                <td className="p-3">
                  <Link href={`/admin/aktionen/${a.code}`} className="font-semibold text-primary hover:underline">{a.gruppenname}</Link>
                  <div className="text-sm text-ink-muted"><span className="tabular">{a.code}</span> · {AKTION_TYP_LABEL[a.typ]} · Start {datum(a.startDatum)}</div>
                </td>
                <td className="p-3">
                  <Badge ton={STATUS_TON[a.status]}>{STATUS_LABEL[a.status]}</Badge>
                  {a.db && a.vorlaeufig && (
                    <div className="mt-1 text-xs text-ink-muted">{["laufend", "vorbereitung", "pausiert"].includes(a.status) ? "vorläufig, Stand heute" : "noch ohne Rechnung"}</div>
                  )}
                </td>
                <td className="tabular p-3 text-right">{zahl(a.artikel)}</td>
                <td className="tabular p-3 text-right">{a.artikelJePerson === null ? "–" : zahl(a.artikelJePerson)}</td>
                <td className="tabular p-3 text-right">{a.teilnehmer ? `${a.mitBestellung}/${a.teilnehmer}` : "–"}</td>
                <td className="tabular p-3 text-right">{euro(a.umsatz)}</td>
                {a.db ? (
                  <>
                    <td className="tabular p-3 text-right">{euro(a.db.nettoerloes)}</td>
                    <td className="tabular p-3 text-right">{abzug(a.db.einkauf)}</td>
                    <td className="tabular p-3 text-right">{abzug(a.db.kampagnenweg)}</td>
                    <td className="tabular p-3 text-right">{abzug(a.db.packen + a.db.betreuung)}</td>
                    <td className={cn("tabular p-3 text-right font-bold", a.db.deckungsbeitrag < 0 ? "text-danger" : "text-money")}>{euro(a.db.deckungsbeitrag)}</td>
                  </>
                ) : (
                  <td className="p-3 text-right text-sm" colSpan={5}>storniert</td>
                )}
                <td className="tabular p-3 text-right">{a.offen > 0 ? euro(a.offen) : "–"}</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="bg-sand/70 font-bold">
            <tr>
              <th scope="row" className="p-3" colSpan={6}>Summe ohne Storno</th>
              <td className="tabular p-3 text-right">{euro(d.aktionen.reduce((s, a) => s + (a.db?.nettoerloes ?? 0), 0))}</td>
              <td className="tabular p-3 text-right">{abzug(d.deckungsbeitrag.einkauf)}</td>
              <td className="tabular p-3 text-right">{abzug(d.deckungsbeitrag.kampagnenweg)}</td>
              <td className="tabular p-3 text-right">{abzug(d.deckungsbeitrag.pauschalen)}</td>
              <td className={cn("tabular p-3 text-right", d.deckungsbeitrag.summe < 0 ? "text-danger" : "text-money")}>{euro(d.deckungsbeitrag.summe)}</td>
              <td className="tabular p-3 text-right">{euro(d.geld.offen)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="mt-2 text-sm text-ink-muted">„Umwandlung“ = eingetragene Teilnehmende mit mindestens einer Bestellung. „Pauschalen“ = Packen und Betreuung.</p>
    </section>
  );
}

function Kampagnen({ d }: { d: KennzahlenDaten }) {
  return (
    <section aria-labelledby="kennzahlen-kampagnen">
      <h2 id="kennzahlen-kampagnen" className="mt-10 text-xl font-bold">Kampagnenweg</h2>
      {d.kampagnen.length === 0 ? (
        <Leerzustand className="mt-3" titel="Keine Kampagne im Zeitraum" text="Keine der Aktionen fällt in eine Kampagne." />
      ) : (
        <div className="mt-3 grid gap-6">
          {d.kampagnen.map((k) => (
            <Card key={k.id}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-lg font-bold">{k.name}</h3>
                <Badge ton={k.imBudget ? "money" : "danger"}>{k.imBudget ? "im Budget" : "über Budget"}</Badge>
              </div>
              <dl className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Kachel label="Aktionen" wert={zahl(k.aktionen)} unter={`${zahl(k.zielErreicht)} mit Ziel erreicht`} klein />
                <Kachel label="Kosten gesamt" wert={euro(k.kosten)} unter={`Budget ${euro(k.budgetGesamt)}`} gefahr={!k.imBudget} klein />
                <Kachel label="Kosten je Aktion" wert={euro(k.kostenJeAktion)} unter={`Budget ${euro(k.budgetJeAktion)} je Aktion`} klein />
                <Kachel label="Teuerste Aktion" wert={euro(k.kostenMax)} unter={`${zahl(k.ueberBudget)} über dem Budget je Aktion`} gefahr={k.ueberBudget > 0} klein />
              </dl>
              <div className="mt-4 overflow-x-auto rounded-xl border border-line">
                <table className="w-full min-w-[36rem] text-left text-[15px]">
                  <caption className="sr-only">Gewählte Spuren je Stufe – {k.name}</caption>
                  <thead className="border-b border-line bg-sand/60 text-sm">
                    <tr>
                      <th scope="col" className="p-3">Stufe</th>
                      <th scope="col" className="p-3 text-right">Erreicht</th>
                      {SPUREN.map((sp) => <th key={sp} scope="col" className="p-3 text-right">{SPUR_LABEL[sp]}</th>)}
                      <th scope="col" className="p-3 text-right">Noch offen</th>
                    </tr>
                  </thead>
                  <tbody>
                    {k.stufen.map((st) => (
                      <tr key={st.abArtikeln} className="border-b border-line last:border-0">
                        <th scope="row" className="p-3 font-normal">ab {zahl(st.abArtikeln)} Artikeln</th>
                        <td className="tabular p-3 text-right">{st.erreicht}</td>
                        {SPUREN.map((sp) => (
                          <td key={sp} className="tabular p-3 text-right">
                            {st.gewaehlt[sp]}
                            {st.erreicht > 0 && <span className="text-sm text-ink-muted"> ({Math.round((st.gewaehlt[sp] / st.erreicht) * 100)} %)</span>}
                          </td>
                        ))}
                        <td className="tabular p-3 text-right">{st.offen || "–"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          ))}
        </div>
      )}
      <p className="mt-2 text-sm text-ink-muted">Kosten = was uns die gewählten Belohnungen kosten (inkl. Ziel und Platz 1), ohne stornierte Aktionen. Budget wie unter „Kampagnenweg“: Anteil der Marge bis zum Ziel.</p>
    </section>
  );
}

function Produkte({ d }: { d: KennzahlenDaten }) {
  return (
    <section aria-labelledby="kennzahlen-produkte">
      <h2 id="kennzahlen-produkte" className="mt-10 text-xl font-bold">Beliebteste Produkte</h2>
      {d.produkte.length === 0 ? (
        <Leerzustand className="mt-3" titel="Noch keine Verkäufe" />
      ) : (
        <div className="mt-3 overflow-x-auto rounded-xl border border-line bg-surface">
          <table className="w-full min-w-[52rem] text-left text-[15px]">
            <caption className="sr-only">Verkaufte Produkte nach Menge</caption>
            <thead className="border-b border-line bg-sand/60 text-sm">
              <tr>
                <th scope="col" className="p-3">Produkt</th>
                <th scope="col" className="p-3 text-right">Stück</th>
                <th scope="col" className="p-3 text-right">Anteil</th>
                <th scope="col" className="p-3 text-right">in Aktionen</th>
                <th scope="col" className="p-3 text-right">Umsatz</th>
                <th scope="col" className="p-3 text-right">Gruppenanteil</th>
                <th scope="col" className="p-3 text-right">Einkauf <span className="font-normal text-ink-muted">(Annahme)</span></th>
              </tr>
            </thead>
            <tbody>
              {d.produkte.map((p) => (
                <tr key={p.produktId} className="border-b border-line last:border-0">
                  <th scope="row" className="p-3 font-normal">
                    {p.name}
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-sand" aria-hidden>
                      <div className="h-full rounded-full" style={{ width: `${(p.menge / d.produkte[0].menge) * 100}%`, background: p.farbe }} />
                    </div>
                  </th>
                  <td className="tabular p-3 text-right font-semibold">{zahl(p.menge)}</td>
                  <td className="tabular p-3 text-right">{prozent(p.anteilArtikel)}</td>
                  <td className="tabular p-3 text-right">{zahl(p.aktionen)}</td>
                  <td className="tabular p-3 text-right">{euro(p.umsatz)}</td>
                  <td className="tabular p-3 text-right">{euro(p.gruppenanteil)}</td>
                  <td className="tabular p-3 text-right">{p.einkauf === null ? "–" : euro(p.einkauf)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function Kachel({ label, wert, unter, betont, gefahr, annahme, klein }: { label: string; wert: string; unter?: string; betont?: boolean; gefahr?: boolean; annahme?: boolean; klein?: boolean }) {
  return (
    <Card className={cn(klein ? "p-4" : "p-5", betont && "border-primary")}>
      <dt className="flex flex-wrap items-center gap-1.5 text-sm text-ink-muted">{label}{annahme && <Badge ton="warning">Annahme</Badge>}</dt>
      <dd className={cn("tabular mt-1 font-display font-bold", klein ? "text-2xl" : "text-3xl", gefahr && "text-danger")}>{wert}</dd>
      {unter && <dd className="mt-1 text-sm text-ink-muted">{unter}</dd>}
    </Card>
  );
}
