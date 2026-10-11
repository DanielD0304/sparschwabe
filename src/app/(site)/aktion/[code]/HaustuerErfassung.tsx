"use client";

import { Loader2, Store, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Feld, Input, Select } from "@/components/ui/form";
import { Card } from "@/components/ui/misc";
import { Hinweis } from "@/components/ui/hinweis";
import { korbAendern, positionenAusKorb, ProduktRaster, type Korb } from "@/components/ProduktAuswahl";
import type { Aktion } from "@/data/types";
import { bestellWerte } from "@/lib/berechnungen";
import { euro } from "@/lib/utils";
import { apiSenden } from "@/lib/useApi";

// Vorbestellung: Was an der Haustür bestellt wird, muss ins System – sonst wissen wir nicht, was wir packen sollen.
export function HaustuerErfassung({ aktion, token, onGespeichert }: { aktion: Aktion; token: string | null; onGespeichert: () => void }) {
  const [offen, setOffen] = useState(false);
  const [sendet, setSendet] = useState(false);
  const [serverFehler, setServerFehler] = useState<string | null>(null);
  const [teilnehmerId, setTeilnehmerId] = useState("");
  const [kunde, setKunde] = useState("");
  const [email, setEmail] = useState("");
  const [korb, setKorb] = useState<Korb>({});
  const [fehler, setFehler] = useState<{ teilnehmer?: string; kunde?: string; email?: string; korb?: string }>({});
  const [gespeichert, setGespeichert] = useState<string | null>(null);

  const positionen = positionenAusKorb(korb);
  const w = bestellWerte({ positionen });
  const aendern = (id: string, d: number) => setKorb((k) => korbAendern(k, id, d));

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
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-dashed border-primary/40 bg-primary-soft/40 p-4">
        <p className="text-fliess">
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
        <Hinweis ton="erfolg" symbol className="mt-4 font-medium">
          Gespeichert – {gespeichert}. Nächste Bestellung?
        </Hinweis>
      )}

      {aktion.teilnehmer.length === 0 && (
        <Hinweis ton="warnung" className="mt-4">
          Es hat sich noch niemand eingetragen. Schickt zuerst den <strong>Mitmachen-Link</strong> (Tab „Team“) in eure Gruppe –
          dann könnt ihr hier auswählen, wer verkauft hat.
        </Hinweis>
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
          <legend className="text-fliess font-semibold">Artikel</legend>
          <ProduktRaster korb={korb} onAendern={aendern} />
          {fehler.korb && <p role="alert" className="mt-2 text-sm font-medium text-danger">{fehler.korb}</p>}
        </fieldset>

        {serverFehler && <Hinweis ton="fehler">{serverFehler}</Hinweis>}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
          <p className="tabular text-fliess">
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
