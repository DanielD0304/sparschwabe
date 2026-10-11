"use client";

import { ArrowLeft, CalendarPlus, ClipboardList, ExternalLink, Mail, Phone, Truck, UserRound } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { LieferadresseFormular } from "@/components/LieferadresseFormular";
import { Button } from "@/components/ui/button";
import { Feld, Input, Select, Textarea } from "@/components/ui/form";
import { Badge, Card } from "@/components/ui/misc";
import { Fehlerzustand, Leerzustand, Ladezustand } from "@/components/ui/zustaende";
import { PROTOKOLL_LABEL } from "@/data/admin";
import type { AdminAktionDaten } from "@/data/api";
import { AKTION_STATUS, AKTION_TYP_LABEL, NOTIZ_TYP_LABEL, NOTIZ_TYPEN, type AktionStatus, type NotizTyp } from "@/data/types";
import {
  aktionKennzahlen,
  aktionStatus,
  lieferDatum,
  STATUS_LABEL,
  STATUS_TON,
  STATUS_UEBERGAENGE,
  verlaengerbar,
  VERLAENGERUNG_MAX_TAGE,
} from "@/lib/berechnungen";
import { adresseZeilen } from "@/lib/lieferadresse";
import { apiSenden, useApi } from "@/lib/useApi";
import { useSeitentitel } from "@/lib/useSeitentitel";
import { datum, datumZeit, euro, zahl } from "@/lib/utils";
import { useDarf } from "../../AdminNutzer";
import { detailText } from "../../protokollText";
import { AbrechnungKarte } from "./AbrechnungKarte";

// Beschriftung der Knöpfe je Zielstatus; Schritte zurück heißen „Zurück auf …“.
const AKTION_TEXT: Partial<Record<AktionStatus, string>> = {
  pausiert: "Pausieren",
  laufend: "Fortsetzen",
  storniert: "Stornieren",
  eingekauft: "Als eingekauft markieren",
  geliefert: "Als geliefert markieren",
  bezahlt: "Als bezahlt markieren",
  abgeschlossen: "Abschließen",
};
// Diese Wechsel gehen per Mail an die Kontaktperson (gleiche Regel wie in der API)
const MIT_MAIL = (von: AktionStatus, nach: AktionStatus) =>
  nach === "pausiert" || nach === "storniert" || von === "pausiert" || (von === "bestellschluss" && nach === "eingekauft") || (von === "eingekauft" && nach === "geliefert");
const zurueck = (von: AktionStatus, nach: AktionStatus) => nach !== "laufend" && AKTION_STATUS.indexOf(nach) < AKTION_STATUS.indexOf(von);

export default function AdminAktionPage() {
  const { code } = useParams<{ code: string }>();
  const { daten, fehler, laedt, neuLaden } = useApi<AdminAktionDaten>(`/api/admin/aktionen/${code}`);
  const darfTeam = useDarf("team");
  const [meldung, setMeldung] = useState<{ text: string; ok: boolean } | null>(null);
  useSeitentitel(daten ? `${daten.aktion.gruppenname} · intern` : undefined);

  if (!daten) {
    if (laedt) return <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6"><Ladezustand zeilen={5} /></div>;
    return (
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <Fehlerzustand titel="Aktion konnte nicht geladen werden" text={fehler?.text} aktion={<Button asChild variant="secondary"><Link href="/admin">Zur Übersicht</Link></Button>} />
      </div>
    );
  }

  const { aktion } = daten;
  const status = aktionStatus(aktion);
  const k = aktionKennzahlen(aktion, daten.bestellungen);
  // Offener Betrag vom Server (Paket 12): Rechnungsbetrag minus Zahlungen, vor der Rechnung vorläufig
  const { stand, vorlaeufig } = daten.abrechnung;
  const gesperrt = !darfTeam || !!aktion.anonymisiertAm;

  // Eine Änderung senden, Meldung zeigen, neu laden. Ergebnis: geklappt?
  const aendern = async (body: Record<string, unknown>, erfolg: string) => {
    setMeldung(null);
    try {
      await apiSenden(`/api/admin/aktionen/${aktion.code}`, "PATCH", body);
      setMeldung({ text: erfolg, ok: true });
      await neuLaden();
      return true;
    } catch (e) {
      setMeldung({ text: e instanceof Error ? e.message : "Das hat nicht geklappt.", ok: false });
      return false;
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
      <Link href="/admin" className="inline-flex items-center gap-1 text-sm font-semibold text-ink-muted hover:text-primary">
        <ArrowLeft className="size-4" aria-hidden /> Alle Aktionen
      </Link>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Badge>{AKTION_TYP_LABEL[aktion.typ]}</Badge>
        <Badge ton={STATUS_TON[status]}>{STATUS_LABEL[status]}</Badge>
        <span className="tabular text-sm text-ink-muted">{aktion.code}</span>
      </div>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold sm:text-4xl">{aktion.gruppenname}</h1>
          <p className="text-ink-muted">sammelt für: {aktion.projekt}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="secondary">
            <Link href={`/admin/aktionen/${aktion.code}/packliste`}><ClipboardList /> Packliste & Etiketten</Link>
          </Button>
          {aktion.verwaltungsToken && (
            <Button asChild variant="secondary">
              <Link href={`/aktion/${aktion.code}?k=${encodeURIComponent(aktion.verwaltungsToken)}`}><ExternalLink /> Dashboard der Gruppe</Link>
            </Button>
          )}
        </div>
      </div>

      {meldung && (
        <p role={meldung.ok ? "status" : "alert"} className={`mt-6 rounded-feld p-3 text-sm font-medium ${meldung.ok ? "bg-money-soft text-money" : "bg-danger-soft text-danger"}`}>
          {meldung.text}
        </p>
      )}
      {aktion.anonymisiertAm && (
        <p className="mt-6 rounded-feld bg-sand p-3 text-sm">Diese Aktion ist seit {datum(aktion.anonymisiertAm)} anonymisiert und lässt sich nicht mehr ändern.</p>
      )}

      <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Zahl label="Artikel" wert={zahl(k.artikel)} />
        <Zahl label="Umsatz der Gruppe" wert={euro(k.umsatz)} />
        <Zahl label="Erlös der Gruppe" wert={euro(k.gruppenanteil)} />
        <Zahl label={vorlaeufig ? "Offen (vorläufig, an uns)" : "Offen (laut Rechnung)"} wert={stand.offen > 0 ? euro(stand.offen) : "–"} />
      </dl>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <h2 className="text-xl font-bold">Status</h2>
          <p className="mt-1 text-fliess">
            Aktuell: <strong>{STATUS_LABEL[status]}</strong>.{" "}
            <span className="text-ink-muted">Bestellschluss wird mit dem Datum automatisch erreicht, alle späteren Schritte setzt ihr.</span>
          </p>
          {!gesperrt && (
            <StatusKnoepfe
              status={status}
              onSetzen={(nach) =>
                aendern({ status: nach }, `Status ist jetzt „${STATUS_LABEL[nach]}“.${MIT_MAIL(status, nach) && aktion.kontakt.email ? " Die Kontaktperson ist per Mail informiert." : ""}`)
              }
            />
          )}
        </Card>

        <Card>
          <h2 className="flex items-center gap-2 text-xl font-bold"><CalendarPlus className="size-5" aria-hidden /> Bestellschluss</h2>
          <p className="mt-1 text-fliess">
            <strong>{datumZeit(aktion.endDatum)}</strong>
            {aktion.verlaengertAm && <span className="text-ink-muted"> · verlängert am {datum(aktion.verlaengertAm)}</span>}
          </p>
          {!gesperrt && (verlaengerbar(aktion) ? (
            <Verlaengern onVerlaengern={(tage) => aendern({ verlaengernTage: tage }, `Bestellschluss um ${tage} ${tage === 1 ? "Tag" : "Tage"} verlängert. Die Kontaktperson ist per Mail informiert.`)} />
          ) : (
            <p className="mt-3 text-sm text-ink-muted">
              {aktion.verlaengertAm ? "Der Bestellschluss lässt sich nur einmal verlängern." : "Verlängern geht nur, solange Bestellungen laufen oder gerade Bestellschluss ist."}
            </p>
          ))}
        </Card>

        <Card>
          <h2 className="flex items-center gap-2 text-xl font-bold"><Truck className="size-5" aria-hidden /> Lieferung</h2>
          <p className="mt-1 text-fliess">
            {aktion.liefertermin ? <>Liefertermin: <strong>{datum(lieferDatum(aktion))}</strong></> : <>Noch kein Liefertermin – geschätzt ~{datum(lieferDatum(aktion))}.</>}
          </p>
          <p className="text-sm text-ink-muted">Lieferung an {aktion.kontakt.name || "die Kontaktperson"}, eine Lieferung, pro Person vorsortiert.</p>
          <div className="mt-3 rounded-feld bg-sand/50 p-3 text-fliess">
            <p className="text-sm font-semibold text-ink-muted">Lieferadresse</p>
            {aktion.lieferadresse ? (
              adresseZeilen(aktion.lieferadresse).map((z) => <p key={z}>{z}</p>)
            ) : (
              <p className="font-semibold text-danger">Fehlt noch – ohne Adresse lässt sich die Aktion nicht als eingekauft markieren.</p>
            )}
          </div>
          {!gesperrt && status !== "abgeschlossen" && status !== "storniert" && (
            <details className="mt-2">
              <summary className="cursor-pointer text-sm font-semibold text-primary">{aktion.lieferadresse ? "Lieferadresse ändern" : "Lieferadresse eintragen"}</summary>
              <LieferadresseFormular
                wert={aktion.lieferadresse}
                idPrefix="admin-lieferadresse"
                onSpeichern={async (lieferadresse) => ((await aendern({ lieferadresse }, "Lieferadresse gespeichert.")) ? null : "Das hat nicht geklappt – siehe Meldung oben.")}
              />
            </details>
          )}
          {!gesperrt && status !== "abgeschlossen" && status !== "storniert" && (
            <Liefertermin
              wert={aktion.liefertermin ?? ""}
              onSpeichern={(termin) =>
                aendern({ liefertermin: termin || null }, termin ? "Liefertermin gespeichert. Die Kontaktperson ist per Mail informiert." : "Liefertermin entfernt. Die Kontaktperson ist per Mail informiert.")
              }
            />
          )}
        </Card>

        <Card>
          <h2 className="flex items-center gap-2 text-xl font-bold"><UserRound className="size-5" aria-hidden /> Kontaktperson & Ansprechpartner</h2>
          <p className="mt-2 text-fliess font-semibold">{aktion.kontakt.name || "–"}</p>
          <ul className="mt-1 space-y-1 text-sm">
            {aktion.kontakt.email && <li className="flex items-center gap-2"><Mail className="size-4 text-ink-muted" aria-hidden /><a className="text-primary hover:underline" href={`mailto:${aktion.kontakt.email}`}>{aktion.kontakt.email}</a></li>}
            {aktion.kontakt.telefon && <li className="flex items-center gap-2"><Phone className="size-4 text-ink-muted" aria-hidden /><a className="text-primary hover:underline" href={`tel:${aktion.kontakt.telefon}`}>{aktion.kontakt.telefon}</a></li>}
          </ul>
          <div className="mt-4 border-t border-line pt-4">
            <Feld id="ansprechpartner" label="Ansprechpartner im Team" hinweis="Die Kontaktperson sieht Name, Telefon und E-Mail im Dashboard.">
              <Select
                value={aktion.ansprechpartnerId ?? ""}
                disabled={gesperrt}
                onChange={(e) => {
                  const id = e.target.value;
                  const name = daten.team.find((t) => t.id === id)?.name;
                  aendern({ ansprechpartnerId: id || null }, name ? `${name} ist jetzt Ansprechpartner.` : "Kein Ansprechpartner mehr zugewiesen.");
                }}
              >
                <option value="">niemand</option>
                {daten.team
                  .filter((t) => t.waehlbar || t.id === aktion.ansprechpartnerId)
                  .map((t) => <option key={t.id} value={t.id} disabled={!t.waehlbar}>{t.name}{t.aktiv ? "" : " (deaktiviert)"}</option>)}
              </Select>
            </Feld>
          </div>
        </Card>
      </div>

      <AbrechnungKarte
        daten={daten}
        status={status}
        gesperrt={gesperrt}
        neuLaden={neuLaden}
        statusSetzen={(nach) => aendern({ status: nach }, `Status ist jetzt „${STATUS_LABEL[nach]}“.`)}
      />

      <Notizen code={aktion.code} notizen={daten.notizen} darf={!gesperrt} onNeu={neuLaden} />

      <Card className="mt-6">
        <h2 className="text-xl font-bold">Protokoll dieser Aktion</h2>
        {daten.protokoll.length === 0 ? (
          <Leerzustand className="mt-4" titel="Noch keine Einträge" />
        ) : (
          <ul className="mt-4 divide-y divide-line">
            {daten.protokoll.map((e) => (
              <li key={e.id} className="py-2.5 text-fliess">
                <span className="tabular text-sm text-ink-muted">{datumZeit(e.zeitpunkt)}</span> · <strong>{PROTOKOLL_LABEL[e.aktion] ?? e.aktion}</strong>
                {detailText(e) && <> · {detailText(e)}</>} <span className="text-sm text-ink-muted">· {e.nutzerName}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

function Zahl({ label, wert }: { label: string; wert: string }) {
  return (
    <Card className="p-4">
      <dt className="text-sm text-ink-muted">{label}</dt>
      <dd className="tabular mt-1 font-display text-2xl font-bold">{wert}</dd>
    </Card>
  );
}

// Erlaubte nächste Schritte; Stornieren und Abschließen mit Rückfrage.
function StatusKnoepfe({ status, onSetzen }: { status: AktionStatus; onSetzen: (nach: AktionStatus) => Promise<boolean> }) {
  const [frage, setFrage] = useState<AktionStatus | null>(null);
  const ziele = STATUS_UEBERGAENGE[status];
  useEffect(() => setFrage(null), [status]);
  if (ziele.length === 0) return <p className="mt-3 text-sm text-ink-muted">Keine weiteren Schritte möglich.</p>;
  if (frage) {
    return (
      <div className="mt-4 rounded-feld border border-line bg-sand/40 p-3">
        <p className="text-sm font-semibold">
          {frage === "storniert"
            ? "Aktion wirklich stornieren? Es werden keine Bestellungen mehr angenommen, die Kontaktperson bekommt eine Mail und die Löschfrist beginnt."
            : "Aktion abschließen? Danach sind keine Kampagnen-Wahlen mehr möglich und die Löschfrist beginnt."}
        </p>
        <div className="mt-2 flex gap-2">
          <Button size="sm" variant={frage === "storniert" ? "danger" : "money"} onClick={() => onSetzen(frage)}>Ja, {AKTION_TEXT[frage]?.toLowerCase()}</Button>
          <Button size="sm" variant="ghost" onClick={() => setFrage(null)}>Abbrechen</Button>
        </div>
      </div>
    );
  }
  return (
    <div className="mt-4 flex flex-wrap gap-2">
      {ziele.map((nach) => {
        const rueck = zurueck(status, nach);
        return (
          <Button
            key={nach}
            size="sm"
            variant={nach === "storniert" ? "ghost" : rueck ? "ghost" : nach === "pausiert" ? "secondary" : "primary"}
            className={nach === "storniert" ? "text-danger" : undefined}
            onClick={() => (nach === "storniert" || nach === "abgeschlossen" ? setFrage(nach) : onSetzen(nach))}
          >
            {rueck ? `Zurück auf „${STATUS_LABEL[nach]}“` : AKTION_TEXT[nach]}
          </Button>
        );
      })}
    </div>
  );
}

function Verlaengern({ onVerlaengern }: { onVerlaengern: (tage: number) => Promise<boolean> }) {
  const [tage, setTage] = useState(VERLAENGERUNG_MAX_TAGE);
  return (
    <form
      className="mt-4 flex flex-wrap items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        onVerlaengern(tage);
      }}
    >
      <Feld id="verlaengern" label="Einmalig verlängern um">
        <Select className="w-36" value={tage} onChange={(e) => setTage(Number(e.target.value))}>
          {Array.from({ length: VERLAENGERUNG_MAX_TAGE }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n} {n === 1 ? "Tag" : "Tage"}</option>)}
        </Select>
      </Feld>
      <Button type="submit" variant="secondary" className="h-12">Verlängern</Button>
    </form>
  );
}

function Liefertermin({ wert, onSpeichern }: { wert: string; onSpeichern: (termin: string) => Promise<boolean> }) {
  const [termin, setTermin] = useState(wert);
  useEffect(() => setTermin(wert), [wert]);
  return (
    <form
      className="mt-4 flex flex-wrap items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        onSpeichern(termin);
      }}
    >
      <Feld id="liefertermin" label="Liefertermin">
        <Input type="date" className="w-48" value={termin} onChange={(e) => setTermin(e.target.value)} />
      </Feld>
      <Button type="submit" variant="secondary" className="h-12" disabled={termin === wert}>Speichern</Button>
      {wert && <Button type="button" variant="ghost" className="h-12" onClick={() => onSpeichern("")}>Entfernen</Button>}
    </form>
  );
}

function Notizen({ code, notizen, darf, onNeu }: { code: string; notizen: AdminAktionDaten["notizen"]; darf: boolean; onNeu: () => void }) {
  const [typ, setTyp] = useState<NotizTyp>("anruf");
  const [text, setText] = useState("");
  const [laeuft, setLaeuft] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);

  const speichern = async (e: React.FormEvent) => {
    e.preventDefault();
    setLaeuft(true);
    setFehler(null);
    try {
      await apiSenden(`/api/admin/aktionen/${code}/notizen`, "POST", { typ, text });
      setText("");
      onNeu();
    } catch (err) {
      setFehler(err instanceof Error ? err.message : "Das hat nicht geklappt.");
    }
    setLaeuft(false);
  };

  return (
    <Card className="mt-6">
      <h2 className="text-xl font-bold">Notizen</h2>
      <p className="text-sm text-ink-muted">Absprachen mit der Kontaktperson. Nur intern sichtbar; werden mit der Aktion nach der Löschfrist gelöscht.</p>
      {darf && (
        <form onSubmit={speichern} className="mt-4 grid gap-3 sm:grid-cols-[10rem_1fr]">
          <Feld id="notiz-typ" label="Art">
            <Select value={typ} onChange={(e) => setTyp(e.target.value as NotizTyp)}>
              {NOTIZ_TYPEN.map((t) => <option key={t} value={t}>{NOTIZ_TYP_LABEL[t]}</option>)}
            </Select>
          </Feld>
          <Feld id="notiz-text" label="Notiz" fehler={fehler ?? undefined}>
            <Textarea className="min-h-24" value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} required />
          </Feld>
          <div className="sm:col-start-2">
            <Button type="submit" disabled={laeuft || !text.trim()}>Notiz speichern</Button>
          </div>
        </form>
      )}
      {notizen.length === 0 ? (
        <Leerzustand className="mt-4" titel="Noch keine Notizen" />
      ) : (
        <ul className="mt-4 divide-y divide-line">
          {notizen.map((n) => (
            <li key={n.id} className="py-3">
              <p className="text-sm text-ink-muted">
                <Badge>{NOTIZ_TYP_LABEL[n.typ]}</Badge> <span className="tabular">{datumZeit(n.zeitpunkt)}</span> · {n.autorName}
              </p>
              <p className="mt-1 whitespace-pre-wrap text-fliess">{n.text}</p>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
