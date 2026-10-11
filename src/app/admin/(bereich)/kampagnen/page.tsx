"use client";

import { Crown, Pencil, Plus, Trash2, X } from "lucide-react";
import { useState } from "react";
import { KampagnenwegBrett } from "@/components/Kampagnenweg";
import { Button } from "@/components/ui/button";
import { Feld, Input, Textarea } from "@/components/ui/form";
import { Badge, Card } from "@/components/ui/misc";
import { Fehlerzustand, Ladezustand, Leerzustand } from "@/components/ui/zustaende";
import { Hinweis } from "@/components/ui/hinweis";
import { erzeugeDemoKampagnen } from "@/data/demo";
import { SPUR_LABEL, SPUREN, type Kampagne, type Spur } from "@/data/types";
import { aktionKennzahlen, kampagnenBudget, wegStand } from "@/lib/berechnungen";
import { cn, datum, euro } from "@/lib/utils";
import type { AdminDaten } from "@/data/api";
import { apiSenden, useApi } from "@/lib/useApi";
import { useDarf } from "../AdminNutzer";

// Formularzustand: alles als Text, damit Eingaben frei getippt werden können.
type BelohnungEntwurf = { titel: string; kosten: string; bonusKasse: string };
type Entwurf = {
  id?: string;
  name: string;
  beschreibung: string;
  start: string;
  ende: string;
  aktiv: boolean;
  margeProArtikel: string;
  budgetProzent: string;
  stufen: { abArtikeln: string; optionen: Record<Spur, BelohnungEntwurf> }[];
  ziel: { abArtikeln: string } & BelohnungEntwurf;
  topAktiv: boolean;
  topBetrag: string;
  topBeschreibung: string;
};

const tag = (iso: string) => iso.slice(0, 10);
const zuText = (b: { titel: string; kosten: number; bonusKasse: number }): BelohnungEntwurf => ({ titel: b.titel, kosten: String(b.kosten), bonusKasse: String(b.bonusKasse) });
const ausText = (b: BelohnungEntwurf) => ({ titel: b.titel.trim(), kosten: Number(b.kosten) || 0, bonusKasse: Number(b.bonusKasse) || 0 });
const leereOption = (): BelohnungEntwurf => ({ titel: "", kosten: "0", bonusKasse: "0" });

function alsEntwurf(k: Kampagne, neu = false): Entwurf {
  return {
    id: neu ? undefined : k.id,
    name: neu ? "" : k.name,
    beschreibung: k.beschreibung,
    start: tag(neu ? new Date().toISOString() : k.start),
    ende: tag(neu ? new Date(Date.now() + 120 * 86_400_000).toISOString() : k.ende),
    aktiv: k.aktiv,
    margeProArtikel: String(k.margeProArtikel),
    budgetProzent: String(Math.round(k.budgetAnteil * 100)),
    stufen: [...k.stufen].sort((a, b) => a.abArtikeln - b.abArtikeln).map((st) => ({
      abArtikeln: String(st.abArtikeln),
      optionen: { kasse: zuText(st.optionen.kasse), service: zuText(st.optionen.service), erlebnis: zuText(st.optionen.erlebnis) },
    })),
    ziel: { abArtikeln: String(k.ziel.abArtikeln), ...zuText(k.ziel) },
    topAktiv: !!k.topVerkaeufer,
    topBetrag: String(k.topVerkaeufer?.betrag ?? 25),
    topBeschreibung: k.topVerkaeufer?.beschreibung ?? "25-€-Gutschein",
  };
}

function alsKampagne(e: Entwurf): Omit<Kampagne, "id"> & { id?: string } {
  return {
    id: e.id,
    name: e.name.trim(),
    beschreibung: e.beschreibung.trim(),
    start: new Date(`${e.start}T00:00:00`).toISOString(),
    ende: new Date(`${e.ende}T23:59:59`).toISOString(),
    aktiv: e.aktiv,
    margeProArtikel: Number(e.margeProArtikel) || 0,
    budgetAnteil: (Number(e.budgetProzent) || 0) / 100,
    stufen: e.stufen
      .map((st) => ({
        abArtikeln: Number(st.abArtikeln),
        optionen: { kasse: ausText(st.optionen.kasse), service: ausText(st.optionen.service), erlebnis: ausText(st.optionen.erlebnis) },
      }))
      .sort((a, b) => a.abArtikeln - b.abArtikeln),
    ziel: { abArtikeln: Number(e.ziel.abArtikeln), ...ausText(e.ziel) },
    topVerkaeufer: e.topAktiv ? { betrag: Number(e.topBetrag) || 0, beschreibung: e.topBeschreibung.trim() } : null,
  };
}

type Fehler = Partial<Record<"name" | "zeitraum" | "stufen" | "ziel" | "top", string>>;

function pruefe(e: Entwurf): Fehler {
  const f: Fehler = {};
  if (e.name.trim().length < 3) f.name = "Bitte einen Namen angeben (mind. 3 Zeichen).";
  if (!e.start || !e.ende || e.ende < e.start) f.zeitraum = "Das Ende muss nach dem Start liegen.";
  const schwellen = e.stufen.map((s) => Number(s.abArtikeln));
  const ziel = Number(e.ziel.abArtikeln);
  if (e.stufen.length === 0) f.stufen = "Mindestens eine Stufe anlegen.";
  else if (schwellen.some((n) => !Number.isInteger(n) || n < 1)) f.stufen = "Jede Stufe braucht eine Artikelzahl ≥ 1.";
  else if (new Set(schwellen).size !== schwellen.length) f.stufen = "Zwei Stufen haben dieselbe Artikelzahl.";
  else if (e.stufen.some((s) => SPUREN.some((sp) => s.optionen[sp].titel.trim().length < 2))) f.stufen = "Jede Stufe braucht in allen drei Spuren eine Belohnung.";
  if (!Number.isInteger(ziel) || ziel <= Math.max(0, ...schwellen) || e.ziel.titel.trim().length < 2) f.ziel = "Das Ziel braucht einen Titel und muss über der höchsten Stufe liegen.";
  if (e.topAktiv && (!(Number(e.topBetrag) > 0) || e.topBeschreibung.trim().length < 3)) f.top = "Betrag > 0 € und eine kurze Beschreibung angeben.";
  return f;
}

function BudgetBox({ k }: { k: Omit<Kampagne, "id"> }) {
  const b = kampagnenBudget(k as Kampagne);
  return (
    <dl className="grid grid-cols-2 gap-3 rounded-feld bg-sand/60 p-4 text-sm sm:grid-cols-4">
      <div><dt className="text-ink-muted">Marge bis zum Ziel</dt><dd className="tabular text-lg font-bold">{euro(b.margeBisZiel)}</dd></div>
      <div><dt className="text-ink-muted">Belohnungs-Budget ({Math.round(k.budgetAnteil * 100)} %)</dt><dd className="tabular text-lg font-bold">{euro(b.budget)}</dd></div>
      <div><dt className="text-ink-muted">Günstigster Weg</dt><dd className="tabular text-lg font-bold">{euro(b.guenstigster)}</dd></div>
      <div>
        <dt className="text-ink-muted">Teuerster Weg</dt>
        <dd className={cn("tabular text-lg font-bold", b.imBudget ? "text-money" : "text-danger")}>
          {euro(b.teuerster)} {b.imBudget ? "✓ im Budget" : "⚠ über Budget"}
        </dd>
      </div>
    </dl>
  );
}

export default function KampagnenPage() {
  const { daten, fehler: ladeFehler, laedt, neuLaden } = useApi<AdminDaten>("/api/admin/daten");
  const [serverFehler, setServerFehler] = useState<string | null>(null);
  const [speichert, setSpeichert] = useState(false);
  const darfAendern = useDarf("admin"); // Kampagnen ändern nur Admins
  const kampagnen = daten?.kampagnen ?? [];
  const aktionen = daten?.aktionen ?? [];
  const bestellungen = daten?.bestellungen ?? [];

  // Alle Änderungen gehen an den Server; danach neu laden
  const ausfuehren = async (fn: () => Promise<unknown>) => {
    setServerFehler(null);
    try {
      await fn();
      await neuLaden();
      return true;
    } catch (e) {
      setServerFehler(e instanceof Error ? e.message : "Das hat nicht geklappt.");
      return false;
    }
  };
  const umschalten = (id: string) => ausfuehren(() => apiSenden(`/api/admin/kampagnen/${id}`, "PATCH"));
  const loeschen = (id: string) => ausfuehren(() => apiSenden(`/api/admin/kampagnen/${id}`, "DELETE"));

  const [entwurf, setEntwurf] = useState<Entwurf | null>(null);
  const [fehler, setFehler] = useState<Fehler>({});
  const [loeschFrage, setLoeschFrage] = useState<string | null>(null);
  const [offen, setOffen] = useState<string | null>(null);

  if (!daten) {
    if (laedt) return <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6"><Ladezustand zeilen={3} /></div>;
    return <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6"><Fehlerzustand titel="Daten konnten nicht geladen werden" text={ladeFehler?.text} /></div>;
  }

  // Was kostet jede Kampagne bisher? (gewählte Belohnungen aller betroffenen Aktionen)
  const kosten = (k: Kampagne) => {
    let summe = 0, anzahl = 0, ziel = 0;
    for (const a of aktionen) {
      const st = wegStand(a, aktionKennzahlen(a, bestellungen), [k]);
      if (!st) continue;
      anzahl++;
      summe += st.kostenUns;
      if (st.zielErreicht) ziel++;
    }
    return { summe, anzahl, ziel };
  };

  const setE = (teil: Partial<Entwurf>) => setEntwurf((e) => (e ? { ...e, ...teil } : e));
  const setStufe = (i: number, teil: Partial<Entwurf["stufen"][number]>) =>
    setEntwurf((e) => (e ? { ...e, stufen: e.stufen.map((s, j) => (j === i ? { ...s, ...teil } : s)) } : e));
  const setOption = (i: number, sp: Spur, teil: Partial<BelohnungEntwurf>) =>
    setEntwurf((e) => (e ? { ...e, stufen: e.stufen.map((s, j) => (j === i ? { ...s, optionen: { ...s.optionen, [sp]: { ...s.optionen[sp], ...teil } } } : s)) } : e));

  const absenden = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!entwurf) return;
    const f = pruefe(entwurf);
    setFehler(f);
    if (Object.keys(f).length) return;
    setSpeichert(true);
    const geklappt = await ausfuehren(() => apiSenden("/api/admin/kampagnen", "POST", alsKampagne(entwurf)));
    setSpeichert(false);
    if (geklappt) setEntwurf(null);
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold sm:text-4xl">Kampagnenweg</h1>
          <p className="mt-1 max-w-2xl text-ink-muted">
            Drei Spuren, Belohnungen pro Stufe, oben das Ziel. Pro Stufe wählt die Gruppe genau eine Belohnung – geradeaus oder
            eine Spur schräg. Eine Kampagne gilt für alle Aktionen, die in ihrem Zeitraum starten.
          </p>
        </div>
        {!entwurf && darfAendern && (
          <Button onClick={() => { setFehler({}); setEntwurf(alsEntwurf(kampagnen[0] ?? erzeugeDemoKampagnen()[0], true)); }}>
            <Plus /> Neue Kampagne
          </Button>
        )}
      </div>

      {entwurf && (
        <Card className="mt-6 border-2 border-primary/30">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold">{entwurf.id ? "Kampagne bearbeiten" : "Neue Kampagne"}</h2>
            <Button variant="ghost" size="icon" aria-label="Abbrechen" onClick={() => setEntwurf(null)}><X /></Button>
          </div>
          <form noValidate onSubmit={absenden} className="mt-4 space-y-6">
            <div className="grid gap-5 sm:grid-cols-2">
              <Feld id="k-name" label="Name" fehler={fehler.name}>
                <Input value={entwurf.name} onChange={(e) => setE({ name: e.target.value })} />
              </Feld>
              <div className="grid grid-cols-2 gap-3">
                <Feld id="k-start" label="Start" fehler={fehler.zeitraum}>
                  <Input type="date" value={entwurf.start} onChange={(e) => setE({ start: e.target.value })} />
                </Feld>
                <Feld id="k-ende" label="Ende">
                  <Input type="date" value={entwurf.ende} onChange={(e) => setE({ ende: e.target.value })} />
                </Feld>
              </div>
            </div>
            <Feld id="k-beschreibung" label="Beschreibung" optional>
              <Textarea className="min-h-20" value={entwurf.beschreibung} onChange={(e) => setE({ beschreibung: e.target.value })} />
            </Feld>

            <fieldset className="grid gap-4 sm:grid-cols-[1fr_1fr_2fr]">
              <legend className="mb-2 text-fliess font-semibold">Budget (wie im Finanzplan, Tab „Stufen“)</legend>
              <Feld id="k-marge" label="Marge pro Artikel (€)" hinweis="Finanzplan: Fazit">
                <Input type="number" step="0.01" min={0} value={entwurf.margeProArtikel} onChange={(e) => setE({ margeProArtikel: e.target.value })} />
              </Feld>
              <Feld id="k-budget" label="Max. Anteil für Belohnungen (%)">
                <Input type="number" min={0} max={100} value={entwurf.budgetProzent} onChange={(e) => setE({ budgetProzent: e.target.value })} />
              </Feld>
              <div className="self-end"><BudgetBox k={alsKampagne(entwurf)} /></div>
            </fieldset>

            <fieldset>
              <legend className="text-fliess font-semibold">Ziel (oben, alle Wege enden hier)</legend>
              <div className="mt-2 grid gap-3 sm:grid-cols-[8rem_1fr_7rem_7rem]">
                <Feld id="z-ab" label="ab Artikeln"><Input type="number" min={1} value={entwurf.ziel.abArtikeln} onChange={(e) => setE({ ziel: { ...entwurf.ziel, abArtikeln: e.target.value } })} /></Feld>
                <Feld id="z-titel" label="Belohnung"><Input value={entwurf.ziel.titel} onChange={(e) => setE({ ziel: { ...entwurf.ziel, titel: e.target.value } })} /></Feld>
                <Feld id="z-kosten" label="Kosten €"><Input type="number" min={0} value={entwurf.ziel.kosten} onChange={(e) => setE({ ziel: { ...entwurf.ziel, kosten: e.target.value } })} /></Feld>
                <Feld id="z-kasse" label="davon Kasse €"><Input type="number" min={0} value={entwurf.ziel.bonusKasse} onChange={(e) => setE({ ziel: { ...entwurf.ziel, bonusKasse: e.target.value } })} /></Feld>
              </div>
              {fehler.ziel && <p role="alert" className="mt-2 text-sm font-medium text-danger">{fehler.ziel}</p>}
            </fieldset>

            <fieldset>
              <legend className="text-fliess font-semibold">Stufen</legend>
              <p className="text-sm text-ink-muted">„Kosten“ = was uns die Belohnung kostet (0 € = Partnerleistung). „Kasse“ = davon direkt in die Kasse der Gruppe.</p>
              <div className="mt-3 space-y-3">
                {entwurf.stufen.map((st, i) => (
                  <div key={i} className="rounded-feld border border-line p-3">
                    <div className="flex items-end gap-2">
                      <div className="w-32">
                        <label htmlFor={`st-${i}`} className="text-sm font-medium">ab Artikeln</label>
                        <Input id={`st-${i}`} type="number" min={1} value={st.abArtikeln} onChange={(e) => setStufe(i, { abArtikeln: e.target.value })} />
                      </div>
                      <Button type="button" variant="ghost" size="icon" className="ml-auto" aria-label={`Stufe ${st.abArtikeln} entfernen`} onClick={() => setE({ stufen: entwurf.stufen.filter((_, j) => j !== i) })}>
                        <Trash2 />
                      </Button>
                    </div>
                    <div className="mt-2 grid gap-3 md:grid-cols-3">
                      {SPUREN.map((sp) => (
                        <div key={sp} className="rounded-lg bg-sand/50 p-2">
                          <p className="text-xs font-bold">{SPUR_LABEL[sp]}</p>
                          <label htmlFor={`st-${i}-${sp}-t`} className="sr-only">{SPUR_LABEL[sp]}: Belohnung</label>
                          <Input id={`st-${i}-${sp}-t`} className="mt-1 h-10 text-sm" value={st.optionen[sp].titel} onChange={(e) => setOption(i, sp, { titel: e.target.value })} />
                          <div className="mt-1 grid grid-cols-2 gap-1">
                            <label className="text-mini text-ink-muted">Kosten €<Input type="number" min={0} className="h-9 text-sm" value={st.optionen[sp].kosten} onChange={(e) => setOption(i, sp, { kosten: e.target.value })} /></label>
                            <label className="text-mini text-ink-muted">Kasse €<Input type="number" min={0} className="h-9 text-sm" value={st.optionen[sp].bonusKasse} onChange={(e) => setOption(i, sp, { bonusKasse: e.target.value })} /></label>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
              <Button type="button" variant="secondary" size="sm" className="mt-3" onClick={() => setE({ stufen: [...entwurf.stufen, { abArtikeln: "", optionen: { kasse: leereOption(), service: leereOption(), erlebnis: leereOption() } }] })}>
                <Plus /> Stufe hinzufügen
              </Button>
              {fehler.stufen && <p role="alert" className="mt-2 text-sm font-medium text-danger">{fehler.stufen}</p>}
            </fieldset>

            <fieldset className="rounded-feld bg-sand/60 p-4">
              <legend className="sr-only">Extra für Platz 1</legend>
              <label className="flex items-center gap-2 font-semibold">
                <input type="checkbox" className="size-4 accent-[var(--color-primary)]" checked={entwurf.topAktiv} onChange={(e) => setE({ topAktiv: e.target.checked })} />
                <Crown className="size-4 text-gold-dunkel" aria-hidden /> Zusätzlich: Extra für Platz 1 jeder Aktion (nicht im Finanzplan)
              </label>
              {entwurf.topAktiv && (
                <div className="mt-3 grid gap-4 sm:grid-cols-[10rem_1fr]">
                  <Feld id="k-top-betrag" label="Wert in €"><Input type="number" min={1} value={entwurf.topBetrag} onChange={(e) => setE({ topBetrag: e.target.value })} /></Feld>
                  <Feld id="k-top-beschreibung" label="Was gibt es?" fehler={fehler.top}><Input value={entwurf.topBeschreibung} onChange={(e) => setE({ topBeschreibung: e.target.value })} /></Feld>
                </div>
              )}
            </fieldset>

            <label className="flex items-center gap-2 text-fliess font-medium">
              <input type="checkbox" className="size-4 accent-[var(--color-primary)]" checked={entwurf.aktiv} onChange={(e) => setE({ aktiv: e.target.checked })} />
              Aktiv
            </label>

            <div className="flex gap-3 border-t border-line pt-5">
              <Button type="submit" disabled={speichert}>{speichert ? "Speichert …" : "Speichern"}</Button>
              <Button type="button" variant="ghost" onClick={() => setEntwurf(null)}>Abbrechen</Button>
            </div>
          </form>
        </Card>
      )}

      {serverFehler && <Hinweis ton="fehler" className="mt-6">{serverFehler}</Hinweis>}

      <div className="mt-8 space-y-4">
        {kampagnen.length === 0 ? (
          <Leerzustand titel="Noch keine Kampagne" text="Legt einen Kampagnenweg an – die Vorlage aus dem Finanzplan ist vorausgefüllt." />
        ) : (
          kampagnen.map((k) => {
            const kst = kosten(k);
            const laeuft = k.aktiv && new Date(k.start).getTime() <= Date.now() && Date.now() <= new Date(k.ende).getTime();
            return (
              <Card key={k.id}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-xl font-bold">{k.name}</h2>
                      <Badge ton={!k.aktiv ? "neutral" : laeuft ? "money" : "warning"}>{!k.aktiv ? "Pausiert" : laeuft ? "Läuft" : "Geplant/abgelaufen"}</Badge>
                    </div>
                    <p className="tabular text-sm text-ink-muted">{datum(k.start)} – {datum(k.ende)} · {k.stufen.length} Stufen · Ziel bei {k.ziel.abArtikeln} Artikeln</p>
                  </div>
                  {darfAendern && <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="secondary" onClick={() => umschalten(k.id)}>{k.aktiv ? "Pausieren" : "Aktivieren"}</Button>
                    <Button size="sm" variant="secondary" onClick={() => { setFehler({}); setEntwurf(alsEntwurf(k)); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
                      <Pencil /> Bearbeiten
                    </Button>
                    {loeschFrage === k.id ? (
                      <>
                        <Button size="sm" variant="danger" onClick={() => { loeschen(k.id); setLoeschFrage(null); }}>Wirklich löschen</Button>
                        <Button size="sm" variant="ghost" onClick={() => setLoeschFrage(null)}>Abbrechen</Button>
                      </>
                    ) : (
                      <Button size="sm" variant="ghost" onClick={() => setLoeschFrage(k.id)} aria-label={`${k.name} löschen`}><Trash2 /></Button>
                    )}
                  </div>}
                </div>
                <div className="mt-4"><BudgetBox k={k} /></div>
                <dl className="mt-4 grid grid-cols-3 gap-3 text-sm">
                  <div><dt className="text-ink-muted">Aktionen in der Kampagne</dt><dd className="tabular text-lg font-bold">{kst.anzahl}</dd></div>
                  <div><dt className="text-ink-muted">Ziel erreicht</dt><dd className="tabular text-lg font-bold">{kst.ziel}</dd></div>
                  <div><dt className="text-ink-muted">Kosten bisher</dt><dd className="tabular text-lg font-bold">{euro(kst.summe)}</dd></div>
                </dl>
                <Button size="sm" variant="link" className="mt-3" onClick={() => setOffen(offen === k.id ? null : k.id)} aria-expanded={offen === k.id}>
                  {offen === k.id ? "Weg ausblenden" : "Weg mit Kosten anzeigen"}
                </Button>
                {offen === k.id && <div className="mt-4"><KampagnenwegBrett kampagne={k} kostenZeigen /></div>}
              </Card>
            );
          })
        )}
      </div>
    </div>
  );
}
