"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Feld, Input } from "@/components/ui/form";
import type { Lieferadresse } from "@/data/types";
import { gleicheAdresse, LEERE_ADRESSE, lieferadressePruefen } from "@/lib/lieferadresse";

// Lieferadresse der Kontaktperson (Paket 11) – im Dashboard und im internen Bereich. Prüft wie der Server.
// onSpeichern liefert eine Fehlermeldung oder null bei Erfolg.
export function LieferadresseFormular({
  wert,
  onSpeichern,
  idPrefix = "lieferadresse",
  knopf = "Lieferadresse speichern",
}: {
  wert: Lieferadresse | null | undefined;
  onSpeichern: (adresse: Lieferadresse) => Promise<string | null>;
  idPrefix?: string;
  knopf?: string;
}) {
  const [a, setA] = useState<Lieferadresse>(wert ?? LEERE_ADRESSE);
  const [fehler, setFehler] = useState<string | null>(null);
  const [laeuft, setLaeuft] = useState(false);
  // Nur bei echter Änderung übernehmen – das Dashboard lädt alle paar Sekunden neu (neues Objekt, gleicher Inhalt).
  const gespeichert = JSON.stringify(wert ?? null);
  useEffect(() => setA(wert ?? LEERE_ADRESSE), [gespeichert]);
  const set = (k: keyof Lieferadresse, v: string) => {
    setA((x) => ({ ...x, [k]: v }));
    setFehler(null);
  };

  const speichern = async (e: React.FormEvent) => {
    e.preventDefault();
    const geprueft = lieferadressePruefen(a);
    if (geprueft.fehler || !geprueft.adresse) {
      setFehler(geprueft.fehler ?? "Bitte Straße, Postleitzahl und Ort angeben.");
      return;
    }
    setLaeuft(true);
    setFehler(await onSpeichern(geprueft.adresse));
    setLaeuft(false);
  };

  return (
    <form onSubmit={speichern} className="mt-3 grid gap-3 sm:grid-cols-[8rem_1fr]" noValidate>
      <div className="sm:col-span-2">
        <Feld id={`${idPrefix}-strasse`} label="Straße und Hausnummer">
          <Input value={a.strasse} onChange={(e) => set("strasse", e.target.value)} autoComplete="street-address" maxLength={120} />
        </Feld>
      </div>
      <div className="sm:col-span-2">
        <Feld id={`${idPrefix}-zusatz`} label="Adresszusatz" optional hinweis="z. B. „c/o Vereinsheim“ oder „Hinterhaus, 2. Stock“">
          <Input value={a.zusatz} onChange={(e) => set("zusatz", e.target.value)} maxLength={120} />
        </Feld>
      </div>
      <Feld id={`${idPrefix}-plz`} label="PLZ">
        <Input value={a.plz} onChange={(e) => set("plz", e.target.value.replace(/\D/g, "").slice(0, 5))} inputMode="numeric" autoComplete="postal-code" />
      </Feld>
      <Feld id={`${idPrefix}-ort`} label="Ort">
        <Input value={a.ort} onChange={(e) => set("ort", e.target.value)} autoComplete="address-level2" maxLength={80} />
      </Feld>
      {fehler && <p role="alert" className="text-sm font-medium text-danger sm:col-span-2">{fehler}</p>}
      <div className="sm:col-span-2">
        <Button type="submit" variant="secondary" disabled={laeuft || gleicheAdresse(a, wert ?? null)}>{knopf}</Button>
      </div>
    </form>
  );
}
