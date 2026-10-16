"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Feld, Input, Select, Textarea } from "@/components/ui/form";
import { Hinweis } from "@/components/ui/hinweis";
import { Badge, Card } from "@/components/ui/misc";
import { Fehlerzustand, Ladezustand, Leerzustand } from "@/components/ui/zustaende";
import type { Kontaktanfrage } from "@/data/types";
import {
  ANFRAGE_ART_LABEL,
  ANFRAGE_ARTEN,
  ANFRAGE_STATUS,
  ANFRAGE_STATUS_LABEL,
  ANFRAGE_STATUS_TON,
  anfrageOffen,
  type AnfrageArt,
  type AnfrageStatus,
  PARTNER_ANGEBOTE,
  PFLICHTANGABEN,
  RUECKRUF_ZEITEN,
} from "@/lib/anfragen";
import { berlinTag } from "@/lib/berechnungen";
import { adresseZeilen } from "@/lib/lieferadresse";
import { apiSenden, useApi } from "@/lib/useApi";
import { useSeitentitel } from "@/lib/useSeitentitel";
import { cn, datum, datumZeit } from "@/lib/utils";
import { useDarf } from "../AdminNutzer";

const tag = (t: string) => datum(`${t}T12:00:00Z`);
type StatusFilter = "offen" | "alle" | AnfrageStatus;

// AD-09: alle Anfragen über die Website (Nachricht, Rückruf, Musterpaket, Hersteller & Partner) mit Status, Wiedervorlage
// und interner Notiz. Fällige Wiedervorlagen stehen oben.
export default function AnfragenPage() {
  const { daten, fehler, laedt, neuLaden } = useApi<{ anfragen: Kontaktanfrage[] }>("/api/admin/anfragen", { intervall: 60_000 });
  const darfAendern = useDarf("team");
  const [art, setArt] = useState<AnfrageArt | "alle">("alle");
  const [status, setStatus] = useState<StatusFilter>("offen");
  const [meldung, setMeldung] = useState<{ ton: "erfolg" | "fehler"; text: string } | null>(null);
  useSeitentitel("Anfragen");

  const heute = berlinTag();
  const { faellig, liste } = useMemo(() => {
    const alle = daten?.anfragen ?? [];
    const passt = (a: Kontaktanfrage) =>
      (art === "alle" || a.art === art) && (status === "alle" || (status === "offen" ? anfrageOffen(a.status) : a.status === status));
    const istFaellig = (a: Kontaktanfrage) => !!a.wiedervorlage && a.wiedervorlage <= heute && anfrageOffen(a.status);
    return { faellig: alle.filter(istFaellig), liste: alle.filter((a) => passt(a) && !istFaellig(a)) };
  }, [daten, art, status, heute]);

  if (!daten) {
    if (laedt) return <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6"><Ladezustand zeilen={5} /></div>;
    return (
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
        <Fehlerzustand titel="Anfragen konnten nicht geladen werden" text={fehler?.text} aktion={<Button variant="secondary" onClick={() => neuLaden()}>Erneut versuchen</Button>} />
      </div>
    );
  }

  const speichern = async (a: Kontaktanfrage, aenderung: Partial<Pick<Kontaktanfrage, "status" | "wiedervorlage" | "notiz">>) => {
    setMeldung(null);
    try {
      await apiSenden(`/api/admin/anfragen/${a.id}`, "PATCH", aenderung);
      setMeldung({ ton: "erfolg", text: "Gespeichert." });
      await neuLaden();
      return true;
    } catch (e) {
      setMeldung({ ton: "fehler", text: e instanceof Error ? e.message : "Das hat nicht geklappt." });
      return false;
    }
  };

  const anzahl = (s: (a: Kontaktanfrage) => boolean) => daten.anfragen.filter(s).length;

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
      <h1 className="text-3xl font-bold sm:text-4xl">Anfragen</h1>
      <p className="mt-1 text-ink-muted">
        Nachrichten, Rückrufwünsche, Musterpakete und Angebote von Herstellern & Partnern. Status und Notiz sind nur intern sichtbar.
      </p>

      <div className="mt-6 flex flex-wrap gap-x-6 gap-y-3">
        <FilterGruppe
          label="Art"
          wert={art}
          optionen={[["alle", `Alle (${daten.anfragen.length})`], ...ANFRAGE_ARTEN.map((x) => [x, `${ANFRAGE_ART_LABEL[x]} (${anzahl((a) => a.art === x)})`] as [string, string])]}
          onWahl={(x) => setArt(x as AnfrageArt | "alle")}
        />
        <FilterGruppe
          label="Status"
          wert={status}
          optionen={[["offen", `Offen (${anzahl((a) => anfrageOffen(a.status))})`], ...ANFRAGE_STATUS.map((x) => [x, ANFRAGE_STATUS_LABEL[x]] as [string, string]), ["alle", "Alle"]]}
          onWahl={(x) => setStatus(x as StatusFilter)}
        />
      </div>

      <div aria-live="polite">{meldung && <Hinweis ton={meldung.ton} className="mt-4">{meldung.text}</Hinweis>}</div>

      {faellig.length > 0 && (
        <section aria-labelledby="faellig-titel" className="mt-8">
          <h2 id="faellig-titel" className="text-xl font-bold">Wiedervorlage fällig ({faellig.length})</h2>
          <ul className="mt-3 space-y-3">
            {faellig.map((a) => <AnfrageKarte key={a.id} a={a} faellig darfAendern={darfAendern} onSpeichern={speichern} />)}
          </ul>
        </section>
      )}

      <section aria-labelledby="liste-titel" className="mt-8">
        <h2 id="liste-titel" className="text-xl font-bold">{status === "offen" ? "Offene Anfragen" : "Anfragen"} ({liste.length})</h2>
        {liste.length === 0 ? (
          <Leerzustand className="mt-3" titel="Keine Anfragen" text="Für diese Auswahl gibt es gerade nichts." />
        ) : (
          <ul className="mt-3 space-y-3">
            {liste.map((a) => <AnfrageKarte key={a.id} a={a} darfAendern={darfAendern} onSpeichern={speichern} />)}
          </ul>
        )}
      </section>
    </div>
  );
}

function FilterGruppe({ label, wert, optionen, onWahl }: { label: string; wert: string; optionen: [string, string][]; onWahl: (x: string) => void }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-1.5">
      <span className="mr-1 text-sm font-semibold text-ink-muted">{label}:</span>
      {optionen.map(([x, text]) => (
        <button
          key={x}
          type="button"
          aria-pressed={wert === x}
          onClick={() => onWahl(x)}
          className={cn("rounded-full border px-3 py-1 text-sm font-semibold", wert === x ? "border-primary bg-primary-soft text-primary-hover" : "border-line hover:bg-sand/60")}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

function AnfrageKarte({
  a,
  faellig,
  darfAendern,
  onSpeichern,
}: {
  a: Kontaktanfrage;
  faellig?: boolean;
  darfAendern: boolean;
  onSpeichern: (a: Kontaktanfrage, aenderung: Partial<Pick<Kontaktanfrage, "status" | "wiedervorlage" | "notiz">>) => Promise<boolean>;
}) {
  const d = a.daten;
  const [entwurf, setEntwurf] = useState({ status: a.status, wiedervorlage: a.wiedervorlage ?? "", notiz: a.notiz });
  const [laeuft, setLaeuft] = useState(false);
  const geaendert = entwurf.status !== a.status || entwurf.wiedervorlage !== (a.wiedervorlage ?? "") || entwurf.notiz !== a.notiz;
  const titel = a.art === "partner" ? d.firma : a.gruppe || a.name;

  const angaben: [string, React.ReactNode][] = [
    ["Name", a.name],
    ...(a.email ? [["E-Mail", <a key="m" href={`mailto:${a.email}`} className="text-primary hover:underline">{a.email}</a>] as [string, React.ReactNode]] : []),
    ...(d.telefon ? [["Telefon", <a key="t" href={`tel:${d.telefon.replace(/[^\d+]/g, "")}`} className="text-primary hover:underline">{d.telefon}</a>] as [string, React.ReactNode]] : []),
    ...(d.zeit ? [["Erreichbar", RUECKRUF_ZEITEN[d.zeit]] as [string, React.ReactNode]] : []),
    ...(a.gruppe && a.art !== "partner" ? [["Gruppe", a.gruppe] as [string, React.ReactNode]] : []),
    ...(d.teilnehmer ? [["Gruppengröße", `ca. ${d.teilnehmer}`] as [string, React.ReactNode]] : []),
    ...(d.adresse ? [["Versand an", adresseZeilen(d.adresse).join(", ")] as [string, React.ReactNode]] : []),
    ...(d.website ? [["Website", d.website] as [string, React.ReactNode]] : []),
    ...(d.angebot ? [["Angebot", PARTNER_ANGEBOTE[d.angebot]] as [string, React.ReactNode]] : []),
    ...(d.kategorie ? [["Kategorie", d.kategorie] as [string, React.ReactNode]] : []),
    ...(d.pflichtangaben ? [["Pflichtangaben", PFLICHTANGABEN[d.pflichtangaben]] as [string, React.ReactNode]] : []),
  ];

  return (
    <li>
      <Card className={cn("p-4", faellig && "border-warning")}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-lg font-bold">{titel}</h3>
          <span className="flex flex-wrap items-center gap-1.5">
            <Badge>{ANFRAGE_ART_LABEL[a.art]}</Badge>
            <Badge ton={ANFRAGE_STATUS_TON[a.status]}>{ANFRAGE_STATUS_LABEL[a.status]}</Badge>
            {a.wiedervorlage && <Badge ton={faellig ? "warning" : "neutral"}>Wiedervorlage {tag(a.wiedervorlage)}</Badge>}
          </span>
        </div>
        <p className="text-sm text-ink-muted">
          eingegangen {datumZeit(a.datum)}
          {a.bearbeitetAm && ` · zuletzt bearbeitet ${datumZeit(a.bearbeitetAm)} von ${a.bearbeitetVonName}`}
        </p>
        <dl className="mt-3 grid gap-x-4 gap-y-1 text-fliess sm:grid-cols-[9rem_1fr]">
          {angaben.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-sm font-semibold text-ink-muted">{k}</dt>
              <dd className="break-words">{v}</dd>
            </div>
          ))}
        </dl>
        {a.nachricht && <p className="mt-3 whitespace-pre-wrap rounded-feld bg-sand/50 p-3 text-fliess">{a.nachricht}</p>}

        {darfAendern ? (
          <form
            className="mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-2"
            onSubmit={async (e) => {
              e.preventDefault();
              setLaeuft(true);
              await onSpeichern(a, { status: entwurf.status, wiedervorlage: entwurf.wiedervorlage || null, notiz: entwurf.notiz });
              setLaeuft(false);
            }}
          >
            <Feld id={`status-${a.id}`} label="Status">
              <Select value={entwurf.status} onChange={(e) => setEntwurf({ ...entwurf, status: e.target.value as AnfrageStatus })}>
                {ANFRAGE_STATUS.map((s) => <option key={s} value={s}>{ANFRAGE_STATUS_LABEL[s]}</option>)}
              </Select>
            </Feld>
            <Feld id={`wv-${a.id}`} label="Wiedervorlage" optional>
              <Input type="date" value={entwurf.wiedervorlage} onChange={(e) => setEntwurf({ ...entwurf, wiedervorlage: e.target.value })} />
            </Feld>
            <Feld id={`notiz-${a.id}`} label="Interne Notiz" optional className="sm:col-span-2">
              <Textarea value={entwurf.notiz} maxLength={2000} className="min-h-20" onChange={(e) => setEntwurf({ ...entwurf, notiz: e.target.value })} />
            </Feld>
            <div className="sm:col-span-2">
              <Button type="submit" variant="secondary" disabled={!geaendert || laeuft}>Speichern</Button>
            </div>
          </form>
        ) : (
          a.notiz && <p className="mt-3 text-sm"><strong>Notiz:</strong> {a.notiz}</p>
        )}
      </Card>
    </li>
  );
}
