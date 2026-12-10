"use client";

import { Ban, Check, History, Loader2, Pencil } from "lucide-react";
import { useState } from "react";
import { korbAendern, korbAusPositionen, positionenAusKorb, ProduktRaster, type Korb } from "@/components/ProduktAuswahl";
import { Button } from "@/components/ui/button";
import { Feld, Input, Select } from "@/components/ui/form";
import { Badge } from "@/components/ui/misc";
import { Hinweis } from "@/components/ui/hinweis";
import { getProdukt } from "@/data/produkte";
import type { Aktion, BestellAenderung, Bestellposition, Bestellung } from "@/data/types";
import { bestellWerte, gleichePositionen, mitPreisen } from "@/lib/berechnungen";
import { apiSenden } from "@/lib/useApi";
import { datumZeit, euro } from "@/lib/utils";

export const STATUS_LABEL: Record<Bestellung["status"], string> = { bestaetigt: "bestätigt", unbestaetigt: "unbestätigt", storniert: "storniert" };
const STATUS_TON = { bestaetigt: "money", unbestaetigt: "warning", storniert: "danger" } as const;

export function StatusBadge({ b, className }: { b: Bestellung; className?: string }) {
  return <Badge ton={STATUS_TON[b.status]} className={className}>{STATUS_LABEL[b.status]}</Badge>;
}

export const vonKontaktpersonBestaetigt = (b: Bestellung) => b.aenderungen.some((a) => a.art === "bestaetigt" && a.von === "kontaktperson");

const positionenText = (positionen: Bestellposition[]) => positionen.map((p) => `${p.menge}× ${getProdukt(p.produktId)?.name ?? p.produktId}`).join(", ");

// Aufgeklappter Bereich unter einer Bestellung: Bestätigen, Bearbeiten, Stornieren (bis Bestellschluss) und Änderungsverlauf.
// Alles prüft der Server noch einmal (Verwaltungslink, Phase, Status).
export function BestellungVerwalten({
  aktion,
  b,
  token,
  verwaltbar,
  onGeaendert,
}: {
  aktion: Aktion;
  b: Bestellung;
  token: string | null;
  verwaltbar: boolean; // Phase „sammeln“
  onGeaendert: () => Promise<void> | void;
}) {
  const [modus, setModus] = useState<"ansicht" | "bearbeiten" | "stornieren">("ansicht");
  const [sendet, setSendet] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  const [meldung, setMeldung] = useState<string | null>(null);

  const senden = async (method: "POST" | "PATCH" | "DELETE", body: Record<string, unknown>, erfolg: string) => {
    setSendet(true);
    setFehler(null);
    setMeldung(null);
    try {
      await apiSenden(`/api/aktionen/${aktion.code}/bestellungen/${b.id}`, method, { k: token, ...body });
      setModus("ansicht");
      setMeldung(erfolg);
      await onGeaendert();
    } catch (e) {
      setFehler(e instanceof Error ? e.message : "Das hat nicht geklappt.");
    } finally {
      setSendet(false);
    }
  };

  return (
    <div className="space-y-4 rounded-feld bg-sand/40 p-4 text-fliess">
      {meldung && <p role="status" className="flex items-center gap-2 font-medium text-money"><Check className="size-4" aria-hidden /> {meldung}</p>}
      {fehler && <Hinweis ton="fehler">{fehler}</Hinweis>}

      {modus === "bearbeiten" ? (
        <BearbeitenFormular aktion={aktion} b={b} sendet={sendet} onAbbrechen={() => setModus("ansicht")} onSpeichern={(body) => senden("PATCH", body, "Änderung gespeichert.")} />
      ) : modus === "stornieren" ? (
        <div className="rounded-feld border border-danger/40 bg-surface p-4">
          <p className="font-semibold">Bestellung von {b.besteller.name} wirklich stornieren?</p>
          <p className="mt-1 text-sm text-ink-muted">Sie zählt dann nicht mehr und wird nicht geliefert. Das lässt sich nicht rückgängig machen.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" className="text-danger" disabled={sendet} onClick={() => senden("DELETE", {}, "Bestellung storniert.")}>
              {sendet ? <Loader2 className="animate-spin" /> : <Ban />} Ja, stornieren
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setModus("ansicht")}>Abbrechen</Button>
          </div>
        </div>
      ) : verwaltbar && b.status !== "storniert" ? (
        <div className="space-y-3">
          {b.status === "unbestaetigt" && (
            <p className="text-sm">
              Noch nicht per Mail bestätigt – zählt erst nach der Bestätigung. Hat {b.besteller.name} die Bestellung z. B. am Telefon
              bestätigt, könnt ihr das hier eintragen.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {b.status === "unbestaetigt" && (
              <Button size="sm" disabled={sendet} onClick={() => senden("POST", {}, "Bestellung bestätigt – sie zählt jetzt mit.")}>
                {sendet ? <Loader2 className="animate-spin" /> : <Check />} Bestellung bestätigen
              </Button>
            )}
            {b.status === "bestaetigt" && (
              <Button size="sm" variant="secondary" onClick={() => { setModus("bearbeiten"); setMeldung(null); }}><Pencil /> Bearbeiten</Button>
            )}
            <Button size="sm" variant="ghost" className="text-danger" onClick={() => { setModus("stornieren"); setMeldung(null); }}><Ban /> Stornieren</Button>
          </div>
        </div>
      ) : !verwaltbar && b.status !== "storniert" ? (
        <p className="text-sm text-ink-muted">Der Bestellschluss ist vorbei – Bestellungen lassen sich nicht mehr ändern. Bei Fragen meldet euch bei uns.</p>
      ) : null}

      <Verlauf aktion={aktion} b={b} />
    </div>
  );
}

function BearbeitenFormular({
  aktion,
  b,
  sendet,
  onAbbrechen,
  onSpeichern,
}: {
  aktion: Aktion;
  b: Bestellung;
  sendet: boolean;
  onAbbrechen: () => void;
  onSpeichern: (body: Record<string, unknown>) => void;
}) {
  const haustuer = b.quelle === "haustuer";
  const [korb, setKorb] = useState<Korb>(() => korbAusPositionen(b.positionen));
  const [teilnehmerId, setTeilnehmerId] = useState(b.teilnehmerId ?? "");
  const [name, setName] = useState(b.besteller.name);
  const [email, setEmail] = useState(b.besteller.email);
  const [hinweis, setHinweis] = useState<string | null>(null);
  const positionen = positionenAusKorb(korb);
  const w = bestellWerte({ positionen: mitPreisen(positionen, b.positionen) }); // vorhandene Produkte zum eingefrorenen Preis, wie der Server

  const speichern = (e: React.FormEvent) => {
    e.preventDefault();
    if (positionen.length === 0) return setHinweis("Mindestens einen Artikel auswählen – oder die Bestellung stornieren.");
    if (haustuer && !teilnehmerId) return setHinweis("Wer hat verkauft?");
    if (haustuer && name.trim().length < 2) return setHinweis("Bitte den Namen der Kundin / des Kunden eintragen.");
    if (haustuer && email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setHinweis("Diese E-Mail-Adresse sieht nicht vollständig aus.");
    setHinweis(null);
    onSpeichern({
      positionen,
      teilnehmerId: teilnehmerId || null,
      ...(haustuer && { besteller: { name: name.trim(), email: email.trim() } }),
    });
  };

  const id = (feld: string) => `bv-${b.id}-${feld}`;
  return (
    <form noValidate onSubmit={speichern} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <Feld id={id("tn")} label="Verkauft von">
          <Select value={teilnehmerId} onChange={(e) => setTeilnehmerId(e.target.value)}>
            {/* Ohne Zuordnung nur für Altbestände, die noch keine Person haben */}
            {haustuer || b.teilnehmerId ? <option value="" disabled={!!b.teilnehmerId}>Bitte wählen …</option> : <option value="">Ohne Zuordnung</option>}
            {[...aktion.teilnehmer].sort((x, y) => x.name.localeCompare(y.name, "de", { numeric: true })).map((t) => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </Select>
        </Feld>
        {haustuer && (
          <>
            <Feld id={id("name")} label="Kundin / Kunde">
              <Input value={name} onChange={(e) => setName(e.target.value)} />
            </Feld>
            <Feld id={id("mail")} label="E-Mail" optional>
              <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            </Feld>
          </>
        )}
      </div>
      <fieldset>
        <legend className="font-semibold">Artikel</legend>
        <ProduktRaster korb={korb} bisher={korbAusPositionen(b.positionen)} onAendern={(p, d) => setKorb((k) => korbAendern(k, p, d))} />
      </fieldset>
      {hinweis && <p role="alert" className="text-sm font-medium text-danger">{hinweis}</p>}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
        <p className="tabular">{w.artikel} Artikel · {euro(w.umsatz)} · <strong className="text-money">{euro(w.gruppenanteil)} für euch</strong></p>
        <div className="flex gap-2">
          <Button type="button" size="sm" variant="ghost" onClick={onAbbrechen}>Abbrechen</Button>
          <Button type="submit" size="sm" disabled={sendet}>{sendet ? <><Loader2 className="animate-spin" /> Speichert …</> : "Änderung speichern"}</Button>
        </div>
      </div>
    </form>
  );
}

const ART_LABEL: Record<BestellAenderung["art"], string> = { geaendert: "geändert", storniert: "storniert", bestaetigt: "bestätigt" };

// Änderungsverlauf (aus Paket 04, ergänzt um Änderungen der Kontaktperson), neueste zuerst.
function Verlauf({ aktion, b }: { aktion: Aktion; b: Bestellung }) {
  const person = (tid: string | null) => (tid ? (aktion.teilnehmer.find((t) => t.id === tid)?.name ?? "?") : "Direkt");
  const eintraege = [...b.aenderungen].reverse();
  return (
    <div>
      <p className="flex items-center gap-1.5 font-semibold"><History className="size-4" aria-hidden /> Verlauf</p>
      <ul className="mt-2 space-y-2 text-sm">
        {eintraege.map((a) => (
          <li key={a.zeitpunkt + a.art}>
            <span className="tabular text-ink-muted">{datumZeit(a.zeitpunkt)}</span> ·{" "}
            <strong>{ART_LABEL[a.art]}</strong> {a.von === "kontaktperson" ? "von Kontaktperson" : "von der bestellenden Person"}
            {a.art === "geaendert" && a.nachher && !gleichePositionen(a.vorher, a.nachher) && (
              <span className="block text-ink-muted">
                Vorher: {positionenText(a.vorher)} → Jetzt: {positionenText(a.nachher ?? [])}
              </span>
            )}
            {a.verkauftVon && <span className="block text-ink-muted">Verkauft von: {person(a.verkauftVon.vorher)} → {person(a.verkauftVon.nachher)}</span>}
            {a.kundeGeaendert && <span className="block text-ink-muted">Name/E-Mail korrigiert</span>}
          </li>
        ))}
        {b.bestaetigtAm && !vonKontaktpersonBestaetigt(b) && b.quelle === "sammellink" && (
          <li><span className="tabular text-ink-muted">{datumZeit(b.bestaetigtAm)}</span> · <strong>bestätigt</strong> per Mail-Link</li>
        )}
        <li>
          <span className="tabular text-ink-muted">{datumZeit(b.datum)}</span> · <strong>bestellt</strong>{" "}
          {b.quelle === "haustuer" ? "(Haustür, im Dashboard eingetragen)" : "online über den persönlichen Link"}
        </li>
      </ul>
    </div>
  );
}
