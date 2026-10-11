"use client";

// Betrieb (Paket 16): Zustand der Umgebung, Konfigurationshinweise, Mail-Protokoll; Testfehler und Testmail (Rolle admin).
import { AlertTriangle, Bug, CheckCircle2, Mail } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge, Card } from "@/components/ui/misc";
import { Fehlerzustand, Leerzustand, Ladezustand } from "@/components/ui/zustaende";
import { type BetriebDaten, MAIL_EMPFAENGER, MAIL_STATUS, type MailStatus } from "@/data/admin";
import { apiSenden, useApi } from "@/lib/useApi";
import { datumZeit } from "@/lib/utils";
import { useDarf } from "../AdminNutzer";

const UMGEBUNG_LABEL = { lokal: "Lokal", staging: "Staging (Testumgebung)", produktion: "Produktion" } as const;
const STATUS_TON: Record<MailStatus, "money" | "neutral" | "danger" | "warning"> = { versendet: "money", postausgang: "neutral", fehler: "danger", unterdrueckt: "warning" };

export default function BetriebPage() {
  const [nurFehler, setNurFehler] = useState(false);
  const { daten, fehler, laedt, neuLaden } = useApi<BetriebDaten>(`/api/admin/betrieb${nurFehler ? "?nurFehler=1" : ""}`, { intervall: 60_000 });
  const istAdmin = useDarf("admin");

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
      <h1 className="text-3xl font-bold sm:text-4xl">Betrieb</h1>
      <p className="mt-1 max-w-2xl text-ink-muted">
        Zustand dieser Umgebung und alle versendeten Mails. Checkliste für den Livegang, Backups und Wiederherstellung: <code>docs/betrieb.md</code>.
      </p>

      {!daten ? (
        laedt ? <Ladezustand className="mt-6" zeilen={4} /> : <Fehlerzustand className="mt-6" titel="Betriebsdaten konnten nicht geladen werden" text={fehler?.text} />
      ) : (
        <>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Kachel titel="Umgebung" wert={UMGEBUNG_LABEL[daten.umgebung]} />
            <Kachel titel="Version" wert={daten.commit ? `${daten.version} · ${daten.commit}` : daten.version} />
            <Kachel titel="Datenbank" wert={daten.datenbank.ok ? `erreichbar (${daten.datenbank.dauerMs} ms)` : "nicht erreichbar"} gut={daten.datenbank.ok} zusatz={daten.datenbank.art === "postgres" ? "PostgreSQL" : "lokal (PGlite)"} />
            <Kachel titel="Fehlerdienst" wert={daten.fehlerdienst.aktiv ? "aktiv" : "aus"} gut={daten.fehlerdienst.aktiv} zusatz={daten.fehlerdienst.host ?? "FEHLER_DSN nicht gesetzt"} />
          </div>

          <Card className="mt-6">
            <h2 className="flex items-center gap-2 text-xl font-bold">
              {daten.hinweise.length ? <AlertTriangle className="size-5 text-[#7a4b00]" aria-hidden /> : <CheckCircle2 className="size-5 text-money" aria-hidden />} Konfiguration
            </h2>
            {daten.hinweise.length ? (
              <ul className="mt-3 list-disc space-y-1 pl-5 text-[15px]">
                {daten.hinweise.map((h) => <li key={h}>{h}</li>)}
              </ul>
            ) : (
              <p className="mt-2 text-[15px] text-ink-muted">Keine Hinweise.</p>
            )}
            <p className="mt-3 text-sm text-ink-muted">
              Mail: {daten.mail.smtp ? "SMTP eingerichtet" : "kein SMTP (Mails landen im Ordner postausgang/)"}
              {daten.mail.absender && <> · Absenderdomain <strong>{daten.mail.absender}</strong></>}
              {daten.umgebung === "staging" && <> · {daten.mail.stagingAn ? "alle Mails gehen an STAGING_MAIL_AN" : "STAGING_MAIL_AN fehlt"}</>}
            </p>
            {istAdmin && <Tests fehlerdienstAktiv={daten.fehlerdienst.aktiv} onGesendet={neuLaden} />}
          </Card>

          <section className="mt-8" aria-labelledby="mails">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 id="mails" className="text-2xl font-bold">Mail-Protokoll</h2>
                <p className="mt-1 text-sm text-ink-muted">
                  Letzte 7 Tage: {(Object.keys(MAIL_STATUS) as MailStatus[]).map((s) => `${daten.mails.letzte7Tage[s]} ${MAIL_STATUS[s].replace(/ \(.*\)/, "").toLowerCase()}`).join(" · ")}.
                  Ohne Empfängeradresse und Inhalt; gelöscht nach der Löschfrist.
                </p>
              </div>
              <label className="flex items-center gap-2 text-[15px] font-semibold">
                <input type="checkbox" className="size-4 accent-primary" checked={nurFehler} onChange={(e) => setNurFehler(e.target.checked)} /> Nur fehlgeschlagene
              </label>
            </div>
            {daten.mails.eintraege.length === 0 ? (
              <Leerzustand className="mt-4" titel={nurFehler ? "Keine fehlgeschlagenen Mails" : "Noch keine Mails"} text={nurFehler ? "Alle Mails wurden zugestellt oder abgelegt." : "Sobald die Website eine Mail verschickt, steht sie hier."} />
            ) : (
              <div className="mt-4 overflow-x-auto rounded-xl border border-line bg-surface">
                <table className="w-full min-w-[44rem] text-left text-[15px]">
                  <caption className="sr-only">Mail-Protokoll, neueste zuerst</caption>
                  <thead className="border-b border-line bg-sand/60 text-sm">
                    <tr>
                      <th scope="col" className="p-3">Zeitpunkt</th>
                      <th scope="col" className="p-3">Empfänger</th>
                      <th scope="col" className="p-3">Betreff</th>
                      <th scope="col" className="p-3">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {daten.mails.eintraege.map((m) => (
                      <tr key={m.id} className="border-b border-line align-top last:border-0">
                        <td className="tabular whitespace-nowrap p-3 text-sm text-ink-muted">{datumZeit(m.zeitpunkt)}</td>
                        <td className="p-3 text-sm">{MAIL_EMPFAENGER[m.empfaenger] ?? m.empfaenger}</td>
                        <td className="p-3">
                          {m.betreff}
                          {m.aktionCode && (
                            <Link href={`/admin/aktionen/${m.aktionCode}`} className="tabular ml-2 text-sm font-semibold text-primary hover:underline">{m.aktionCode}</Link>
                          )}
                        </td>
                        <td className="p-3">
                          <Badge ton={STATUS_TON[m.status]}>{MAIL_STATUS[m.status]}</Badge>
                          {m.umgeleitet && <span className="ml-1 text-xs text-ink-muted">an Testadresse</span>}
                          {m.fehler && <span className="block pt-1 text-xs text-danger">{m.fehler}</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {daten.mails.begrenzt && <p className="mt-3 text-sm text-ink-muted">Es werden die neuesten {daten.mails.eintraege.length} Mails gezeigt.</p>}
          </section>
        </>
      )}
    </div>
  );
}

function Kachel({ titel, wert, zusatz, gut }: { titel: string; wert: string; zusatz?: string; gut?: boolean }) {
  return (
    <Card className="p-4">
      <p className="text-sm font-semibold text-ink-muted">{titel}</p>
      <p className={gut === false ? "mt-1 text-lg font-bold text-danger" : "mt-1 text-lg font-bold"}>{wert}</p>
      {zusatz && <p className="mt-0.5 break-all text-sm text-ink-muted">{zusatz}</p>}
    </Card>
  );
}

function Tests({ fehlerdienstAktiv, onGesendet }: { fehlerdienstAktiv: boolean; onGesendet: () => void }) {
  const [meldung, setMeldung] = useState<string | null>(null);
  const [laeuft, setLaeuft] = useState(false);
  const ausfuehren = async (aktion: "testfehler" | "testmail") => {
    setLaeuft(true);
    setMeldung(null);
    try {
      const r = await apiSenden<{ status: string }>("/api/admin/betrieb", "POST", { aktion });
      setMeldung(r.status === "versendet" ? "Testmail an deine Adresse versendet." : `Testmail: ${r.status}.`);
    } catch (e) {
      const text = e instanceof Error ? e.message : "Das hat nicht geklappt.";
      // Der Testfehler endet absichtlich mit 500 und Fehlernummer
      setMeldung(aktion === "testfehler" ? `Testfehler ausgelöst. Im Fehlerdienst prüfen: keine E-Mail-Adresse, Telefonnummer, IBAN oder Schlüssel. ${text}` : text);
    }
    onGesendet();
    setLaeuft(false);
  };
  return (
    <div className="mt-4 border-t border-line pt-4" aria-live="polite">
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" onClick={() => ausfuehren("testmail")} disabled={laeuft}><Mail /> Testmail an mich</Button>
        <Button size="sm" variant="secondary" onClick={() => ausfuehren("testfehler")} disabled={laeuft || !fehlerdienstAktiv}><Bug /> Testfehler auslösen</Button>
      </div>
      {meldung && <p className="mt-2 text-sm font-semibold">{meldung}</p>}
    </div>
  );
}
