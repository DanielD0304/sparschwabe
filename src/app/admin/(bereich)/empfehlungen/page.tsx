"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Feld, Input, Select } from "@/components/ui/form";
import { Hinweis } from "@/components/ui/hinweis";
import { Badge, Card } from "@/components/ui/misc";
import { Tabelle } from "@/components/ui/tabelle";
import { Fehlerzustand, Ladezustand, Leerzustand } from "@/components/ui/zustaende";
import { type AktionStatus, type Praemie, PRAEMIE_STATUS_LABEL, ZAHLUNGS_ART_LABEL, ZAHLUNGS_ARTEN, type ZahlungsArt } from "@/data/types";
import { aktionStatus, berlinTag, STATUS_LABEL, STATUS_TON } from "@/lib/berechnungen";
import { EMPFEHLUNG_MIN_ARTIKEL, EMPFEHLUNG_PRAEMIE } from "@/lib/brand";
import { apiSenden, useApi } from "@/lib/useApi";
import { useSeitentitel } from "@/lib/useSeitentitel";
import { cn, datum, datumZeit, euro } from "@/lib/utils";
import type { EmpfehlungenDaten } from "@/server/empfehlungen";
import { useDarf } from "../AdminNutzer";

const tag = (t: string) => datum(`${t}T12:00:00Z`);

// Empfehlungsprogramm: offene Prämien zum Auszahlen (bar oder Überweisung, außerhalb der Website) und alle Werbenden
// mit ihren geworbenen Aktionen. Prämien entstehen automatisch, wenn eine geworbene Aktion abgeschlossen wird.
export default function EmpfehlungenPage() {
  const { daten, fehler, laedt, neuLaden } = useApi<EmpfehlungenDaten>("/api/admin/empfehlungen", { intervall: 60_000 });
  const darfAendern = useDarf("team");
  const [meldung, setMeldung] = useState<{ ton: "erfolg" | "fehler"; text: string } | null>(null);
  useSeitentitel("Empfehlungen");

  if (!daten) {
    if (laedt) return <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6"><Ladezustand zeilen={5} /></div>;
    return (
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <Fehlerzustand titel="Daten konnten nicht geladen werden" text={fehler?.text} aktion={<Button variant="secondary" onClick={() => neuLaden()}>Erneut versuchen</Button>} />
      </div>
    );
  }

  const name = (id: string) => daten.werbende.find((w) => w.id === id);
  const gruppe = (code: string) => daten.werbende.flatMap((w) => w.aktionen).find((a) => a.code === code)?.gruppenname ?? code;
  const offen = daten.werbende.flatMap((w) => w.praemien).filter((p) => p.status === "offen").sort((a, b) => a.verdientAm.localeCompare(b.verdientAm));

  const auszahlungSetzen = async (p: Praemie, ausgezahlt: { datum: string; art: ZahlungsArt } | null) => {
    setMeldung(null);
    try {
      await apiSenden(`/api/admin/empfehlungen/${p.id}`, "PATCH", { ausgezahlt });
      setMeldung({ ton: "erfolg", text: ausgezahlt ? `Prämie über ${euro(p.betrag)} als ausgezahlt vermerkt.` : "Auszahlung zurückgenommen." });
      await neuLaden();
      return true;
    } catch (e) {
      setMeldung({ ton: "fehler", text: e instanceof Error ? e.message : "Das hat nicht geklappt." });
      return false;
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
      <h1 className="text-3xl font-bold sm:text-4xl">Empfehlungen</h1>
      <p className="mt-1 text-ink-muted">
        Werbende bekommen {euro(EMPFEHLUNG_PRAEMIE)} je abgeschlossener Aktion mit mindestens {EMPFEHLUNG_MIN_ARTIKEL} Artikeln. Ausgezahlt wird bar oder per
        Überweisung außerhalb der Website – hier nur vermerken. <Link href="/empfehlen" className="font-semibold text-primary hover:underline">Öffentliche Seite</Link>
      </p>

      <dl className="mt-6 grid gap-3 sm:grid-cols-3">
        <Kachel label="Prämien offen" wert={euro(daten.summen.offen)} warnung={daten.summen.anzahlOffen > 0} />
        <Kachel label="Anzahl offen" wert={String(daten.summen.anzahlOffen)} />
        <Kachel label="Bisher ausgezahlt" wert={euro(daten.summen.ausgezahlt)} />
      </dl>

      <div aria-live="polite">{meldung && <Hinweis ton={meldung.ton} className="mt-4">{meldung.text}</Hinweis>}</div>

      <h2 className="mt-10 text-xl font-bold">Offene Prämien</h2>
      {offen.length === 0 ? (
        <Leerzustand className="mt-3" titel="Nichts offen" text="Alle entstandenen Prämien sind ausgezahlt." />
      ) : (
        <ul className="mt-3 space-y-3">
          {offen.map((p) => {
            const w = name(p.werbendeId);
            return (
              <li key={p.id}>
                <Card className="p-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p>
                      <strong>{w?.name ?? "?"}</strong>
                      {w?.email && <> · <a href={`mailto:${w.email}`} className="text-primary hover:underline">{w.email}</a></>}
                      <span className="text-ink-muted"> für </span>
                      <Link href={`/admin/aktionen/${p.aktionCode}`} className="font-semibold text-primary hover:underline">{gruppe(p.aktionCode)}</Link>
                    </p>
                    <p className="tabular font-bold">{euro(p.betrag)} <span className="text-sm font-normal text-ink-muted">seit {datumZeit(p.verdientAm)}</span></p>
                  </div>
                  {darfAendern && <AuszahlungFormular praemie={p} onSpeichern={(a) => auszahlungSetzen(p, a)} />}
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      <h2 className="mt-10 text-xl font-bold">Alle Werbenden</h2>
      {daten.werbende.length === 0 ? (
        <Leerzustand className="mt-3" titel="Noch niemand angemeldet" text="Anmeldung über die Seite „Empfehlen“." />
      ) : (
        <Tabelle beschriftung="Werbende mit geworbenen Aktionen und Prämien" className="min-w-[48rem]" rahmenClassName="mt-3">
          <thead className="border-b border-line bg-sand/60 text-sm">
            <tr>
              <th scope="col" className="p-3">Person</th>
              <th scope="col" className="p-3">Code</th>
              <th scope="col" className="p-3">Geworbene Aktionen</th>
              <th scope="col" className="p-3 text-right">Prämien</th>
            </tr>
          </thead>
          <tbody>
            {daten.werbende.map((w) => (
              <tr key={w.id} className="border-b border-line align-top">
                <td className="p-3">
                  <div className="font-semibold">{w.name}</div>
                  <div className="text-sm text-ink-muted">{w.anonymisiertAm ? "anonymisiert" : w.email}</div>
                  <div className="text-sm text-ink-muted">seit {datum(w.erstellt)}</div>
                </td>
                <td className="tabular p-3">{w.code}</td>
                <td className="p-3">
                  {w.aktionen.length === 0 ? (
                    <span className="text-ink-muted">–</span>
                  ) : (
                    <ul className="space-y-1">
                      {w.aktionen.map((a) => {
                        const s = aktionStatus({ status: a.status as AktionStatus, startDatum: a.startDatum, endDatum: a.endDatum });
                        return (
                          <li key={a.code}>
                            <Link href={`/admin/aktionen/${a.code}`} className="font-semibold text-primary hover:underline">{a.gruppenname}</Link>{" "}
                            <Badge ton={STATUS_TON[s]}>{STATUS_LABEL[s]}</Badge>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </td>
                <td className="p-3 text-right">
                  {w.praemien.length === 0 ? (
                    <span className="text-ink-muted">–</span>
                  ) : (
                    <ul className="space-y-1">
                      {w.praemien.map((p) => (
                        <li key={p.id} className="tabular">
                          {euro(p.betrag)}{" "}
                          <Badge ton={p.status === "ausgezahlt" ? "money" : "warning"}>{PRAEMIE_STATUS_LABEL[p.status]}</Badge>
                          {p.status === "ausgezahlt" && (
                            <div className="text-sm text-ink-muted">
                              {p.ausgezahltAm && tag(p.ausgezahltAm)} · {p.auszahlungArt && ZAHLUNGS_ART_LABEL[p.auszahlungArt]} · {p.ausgezahltVon}
                              {darfAendern && (
                                <>
                                  {" · "}
                                  <button type="button" className="font-semibold text-primary hover:underline" onClick={() => auszahlungSetzen(p, null)}>
                                    zurücknehmen<span className="sr-only">: Auszahlung über {euro(p.betrag)}</span>
                                  </button>
                                </>
                              )}
                            </div>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </Tabelle>
      )}
    </div>
  );
}

function AuszahlungFormular({ praemie, onSpeichern }: { praemie: Praemie; onSpeichern: (a: { datum: string; art: ZahlungsArt }) => Promise<boolean> }) {
  const [a, setA] = useState<{ datum: string; art: ZahlungsArt }>({ datum: berlinTag(), art: "ueberweisung" });
  const [laeuft, setLaeuft] = useState(false);
  return (
    <form
      className="mt-3 grid gap-3 border-t border-line pt-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
      onSubmit={async (e) => {
        e.preventDefault();
        setLaeuft(true);
        await onSpeichern(a);
        setLaeuft(false);
      }}
    >
      <Feld id={`auszahlung-datum-${praemie.id}`} label="Ausgezahlt am">
        <Input type="date" value={a.datum} max={berlinTag()} onChange={(e) => setA({ ...a, datum: e.target.value })} required />
      </Feld>
      <Feld id={`auszahlung-art-${praemie.id}`} label="Art">
        <Select value={a.art} onChange={(e) => setA({ ...a, art: e.target.value as ZahlungsArt })}>
          {ZAHLUNGS_ARTEN.map((x) => <option key={x} value={x}>{ZAHLUNGS_ART_LABEL[x]}</option>)}
        </Select>
      </Feld>
      <Button type="submit" variant="money" disabled={laeuft}>Als ausgezahlt vermerken</Button>
    </form>
  );
}

function Kachel({ label, wert, warnung }: { label: string; wert: string; warnung?: boolean }) {
  return (
    <Card className="p-4">
      <dt className="text-sm text-ink-muted">{label}</dt>
      <dd className={cn("tabular mt-1 font-display text-2xl font-bold", warnung && "text-warning")}>{wert}</dd>
    </Card>
  );
}
