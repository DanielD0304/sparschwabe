"use client";

import { Check, Loader2, Minus, Plus, Store, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Feld, Input, Select } from "@/components/ui/form";
import { Card } from "@/components/ui/misc";
import { PRODUKTE } from "@/data/produkte";
import type { Aktion } from "@/data/types";
import { bestellWerte } from "@/lib/berechnungen";
import { cn, euro } from "@/lib/utils";
import { apiSenden } from "@/lib/useApi";

const MAX_MENGE = 20;

// Vorbestellung: Was an der Haustür bestellt wird, muss ins System – sonst wissen wir nicht, was wir packen sollen.
export function HaustuerErfassung({ aktion, token, onGespeichert }: { aktion: Aktion; token: string | null; onGespeichert: () => void }) {
  const [offen, setOffen] = useState(false);
  const [sendet, setSendet] = useState(false);
  const [serverFehler, setServerFehler] = useState<string | null>(null);
  const [teilnehmerId, setTeilnehmerId] = useState("");
  const [kunde, setKunde] = useState("");
  const [email, setEmail] = useState("");
  const [korb, setKorb] = useState<Record<string, number>>({});
  const [fehler, setFehler] = useState<{ teilnehmer?: string; kunde?: string; email?: string; korb?: string }>({});
  const [gespeichert, setGespeichert] = useState<string | null>(null);

  const positionen = Object.entries(korb).filter(([, m]) => m > 0).map(([produktId, menge]) => ({ produktId, menge }));
  const w = bestellWerte({ positionen });
  const aendern = (id: string, d: number) => setKorb((k) => ({ ...k, [id]: Math.max(0, Math.min(MAX_MENGE, (k[id] ?? 0) + d)) }));

  const speichern = async (e: React.FormEvent) => {
    e.preventDefault();
    const f: typeof fehler = {};
    if (!teilnehmerId) f.teilnehmer = "Wer hat verkauft?";
    if (kunde.trim().length < 2) f.kunde = "Bitte den Namen der Kundin / des Kunden eintragen.";
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) f.email = "Diese E-Mail-Adresse sieht nicht vollständig aus.";
    if (positionen.length === 0) f.korb = "Mindestens einen Artikel auswählen.";
    setFehler(f);
    if (Object.keys(f).length) return;

    setSendet(true);
    setServerFehler(null);
    try {
      // Server speichert, prüft und schickt die Mail ans Team
      await apiSenden(`/api/aktionen/${aktion.code}/bestellungen`, "POST", {
        k: token,
        teilnehmerId,
        name: kunde.trim(),
        email: email.trim(),
        positionen,
      });
    } catch (err) {
      setServerFehler(err instanceof Error ? err.message : "Nicht gespeichert.");
      setSendet(false);
      return;
    }
    setSendet(false);
    onGespeichert();
    setGespeichert(`${kunde.trim()}: ${w.artikel} Artikel, ${euro(w.gruppenanteil)} für euch`);
    // Verkäufer:in bleibt ausgewählt – meist werden mehrere Bestellungen hintereinander eingetragen.
    setKunde("");
    setEmail("");
    setKorb({});
  };

  if (!offen) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-card)] border border-dashed border-primary/40 bg-primary-soft/40 p-4">
        <p className="text-[15px]">
          <strong>Haustür-Bestellungen eintragen:</strong> Alles, was hier bis zum Bestellschluss steht, liefern wir vorsortiert.
        </p>
        <Button size="sm" onClick={() => { setOffen(true); setGespeichert(null); }}>
          <Store /> Bestellung eintragen
        </Button>
      </div>
    );
  }

  return (
    <Card className="border-2 border-primary/30">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold">Haustür-Bestellung eintragen</h2>
          <p className="text-sm text-ink-muted">Bezahlt wird bar bei der Übergabe der Ware.</p>
        </div>
        <Button variant="ghost" size="icon" aria-label="Schließen" onClick={() => setOffen(false)}><X /></Button>
      </div>

      {gespeichert && (
        <p role="status" className="mt-4 flex items-center gap-2 rounded-xl bg-money-soft px-4 py-3 text-[15px] font-medium text-money">
          <Check className="size-4" aria-hidden /> Gespeichert – {gespeichert}. Nächste Bestellung?
        </p>
      )}

      {aktion.teilnehmer.length === 0 && (
        <p className="mt-4 rounded-xl bg-warning-soft px-4 py-3 text-[15px]">
          Es hat sich noch niemand eingetragen. Schickt zuerst den <strong>Mitmachen-Link</strong> (Tab „Team“) in eure Gruppe –
          dann könnt ihr hier auswählen, wer verkauft hat.
        </p>
      )}

      <form noValidate onSubmit={speichern} className="mt-4 space-y-5">
        <div className="grid gap-4 sm:grid-cols-3">
          <Feld id="h-tn" label="Verkauft von" fehler={fehler.teilnehmer}>
            <Select value={teilnehmerId} onChange={(e) => { setTeilnehmerId(e.target.value); setFehler((f) => ({ ...f, teilnehmer: undefined })); }}>
              <option value="">Bitte wählen …</option>
              {[...aktion.teilnehmer].sort((a, b) => a.name.localeCompare(b.name, "de", { numeric: true })).map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </Select>
          </Feld>
          <Feld id="h-kunde" label="Kundin / Kunde" fehler={fehler.kunde}>
            <Input value={kunde} onChange={(e) => { setKunde(e.target.value); setFehler((f) => ({ ...f, kunde: undefined })); }} placeholder="z. B. Familie Weber" />
          </Feld>
          <Feld id="h-mail" label="E-Mail" optional fehler={fehler.email}>
            <Input type="email" value={email} onChange={(e) => { setEmail(e.target.value); setFehler((f) => ({ ...f, email: undefined })); }} />
          </Feld>
        </div>

        <fieldset>
          <legend className="text-[15px] font-semibold">Artikel</legend>
          <ul className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {PRODUKTE.map((p) => {
              const m = korb[p.id] ?? 0;
              return (
                <li key={p.id} className={cn("flex items-center gap-2 rounded-xl border px-3 py-2", m > 0 ? "border-primary bg-primary-soft/40" : "border-line")}>
                  <span className="min-w-0 flex-1 text-[15px] leading-tight">{p.name}</span>
                  <button type="button" onClick={() => aendern(p.id, -1)} disabled={m === 0} aria-label={`${p.name}: eins weniger`} className="grid size-9 place-items-center rounded-full border border-line bg-surface disabled:opacity-30">
                    <Minus className="size-4" />
                  </button>
                  <span className="tabular w-6 text-center font-bold" aria-live="polite">{m}</span>
                  <button type="button" onClick={() => aendern(p.id, 1)} disabled={m >= MAX_MENGE} aria-label={`${p.name}: eins mehr`} className="grid size-9 place-items-center rounded-full bg-primary text-white disabled:opacity-30">
                    <Plus className="size-4" />
                  </button>
                </li>
              );
            })}
          </ul>
          {fehler.korb && <p role="alert" className="mt-2 text-sm font-medium text-danger">{fehler.korb}</p>}
        </fieldset>

        {serverFehler && <p role="alert" className="rounded-xl bg-danger-soft p-3 text-sm font-medium text-danger">{serverFehler}</p>}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
          <p className="tabular text-[15px]">
            {w.artikel} Artikel · {euro(w.umsatz)} bar kassieren · <strong className="text-money">{euro(w.gruppenanteil)} für euch</strong>
          </p>
          <Button type="submit" disabled={sendet}>
            {sendet ? <><Loader2 className="animate-spin" /> Speichert …</> : "Bestellung speichern"}
          </Button>
        </div>
      </form>
    </Card>
  );
}
