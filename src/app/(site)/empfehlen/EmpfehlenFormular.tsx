"use client";

import { Loader2, MailCheck } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useBotSchutz } from "@/components/BotSchutz";
import { Button } from "@/components/ui/button";
import { Feld, Input } from "@/components/ui/form";
import { Card } from "@/components/ui/misc";
import { Checkbox } from "@/components/ui/slider";
import { Fehlerzustand } from "@/components/ui/zustaende";
import { apiSenden } from "@/lib/useApi";

type Felder = { name: string; email: string; volljaehrig: boolean; bedingungen: boolean };
type Fehler = Partial<Record<keyof Felder, string>>;

// Anmeldung als werbende Person. Code und Statuslink kommen per Mail – die Seite zeigt sie bewusst nicht an.
export function EmpfehlenFormular() {
  const [f, setF] = useState<Felder>({ name: "", email: "", volljaehrig: false, bedingungen: false });
  const [fehler, setFehler] = useState<Fehler>({});
  const [status, setStatus] = useState<"offen" | "sendet" | "fertig" | "fehler">("offen");
  const [serverFehler, setServerFehler] = useState<string | null>(null);
  const bot = useBotSchutz();

  const set = <K extends keyof Felder>(k: K, v: Felder[K]) => {
    setF((x) => ({ ...x, [k]: v }));
    setFehler((e) => ({ ...e, [k]: undefined }));
  };

  const senden = async (e: React.FormEvent) => {
    e.preventDefault();
    const neu: Fehler = {};
    if (f.name.trim().length < 2) neu.name = "Bitte gib deinen Namen an.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email)) neu.email = "Diese E-Mail-Adresse sieht nicht vollständig aus.";
    if (!f.volljaehrig) neu.volljaehrig = "Mitmachen können nur volljährige Personen.";
    if (!f.bedingungen) neu.bedingungen = "Bitte bestätige die Teilnahmebedingungen.";
    setFehler(neu);
    if (Object.keys(neu).length) return;
    setStatus("sendet");
    setServerFehler(null);
    try {
      await apiSenden("/api/empfehlen", "POST", { name: f.name.trim(), email: f.email.trim(), volljaehrig: f.volljaehrig, bedingungen: f.bedingungen, ...bot.felder() });
      setStatus("fertig");
    } catch (err) {
      setServerFehler(err instanceof Error ? err.message : null);
      setStatus("fehler");
    }
  };

  if (status === "fertig") {
    return (
      <Card className="text-center" role="status">
        <div className="mx-auto grid size-12 place-items-center rounded-full bg-money-soft"><MailCheck className="size-6 text-money" aria-hidden /></div>
        <h2 className="mt-3 text-2xl font-bold">Schau in dein Postfach</h2>
        <p className="mt-2 text-ink-muted">
          Wir haben dir deinen Empfehlungscode, den Link zum Weitergeben und den Link zu deiner Übersicht an {f.email} geschickt.
          Keine Mail da? Schau im Spam-Ordner nach.
        </p>
      </Card>
    );
  }

  return (
    <Card>
      <h2 className="text-2xl font-bold">Empfehlungscode holen</h2>
      <form noValidate onSubmit={senden} className="mt-5 space-y-5">
        {bot.feld}
        <div className="grid gap-5 sm:grid-cols-2">
          <Feld id="e-name" label="Vor- und Nachname" fehler={fehler.name}>
            <Input value={f.name} onChange={(e) => set("name", e.target.value)} autoComplete="name" maxLength={120} />
          </Feld>
          <Feld id="e-email" label="E-Mail" fehler={fehler.email}>
            <Input type="email" value={f.email} onChange={(e) => set("email", e.target.value)} autoComplete="email" maxLength={200} />
          </Feld>
        </div>
        <Bestaetigung id="e-volljaehrig" checked={f.volljaehrig} onChange={(v) => set("volljaehrig", v)} fehler={fehler.volljaehrig}>
          Ich bin volljährig.
        </Bestaetigung>
        <Bestaetigung id="e-bedingungen" checked={f.bedingungen} onChange={(v) => set("bedingungen", v)} fehler={fehler.bedingungen}>
          Ich habe die <a href="#bedingungen" className="font-semibold text-primary hover:underline">Teilnahmebedingungen</a> gelesen und bin einverstanden.
        </Bestaetigung>
        {status === "fehler" && <Fehlerzustand titel="Das hat nicht geklappt" text={serverFehler ?? "Bitte versuch es noch einmal."} />}
        <p className="text-sm text-ink-muted">
          Wir nutzen Name und E-Mail nur für das Empfehlungsprogramm. Mehr dazu in der{" "}
          <Link href="/datenschutz" className="font-semibold text-primary hover:underline">Datenschutzerklärung</Link>.
        </p>
        <Button type="submit" size="lg" className="w-full sm:w-auto" disabled={status === "sendet"}>
          {status === "sendet" ? <><Loader2 className="animate-spin" /> Wird gesendet …</> : "Code per Mail bekommen"}
        </Button>
      </form>
    </Card>
  );
}

function Bestaetigung({ id, checked, onChange, fehler, children }: { id: string; checked: boolean; onChange: (v: boolean) => void; fehler?: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="flex items-start gap-3">
        <Checkbox
          id={id}
          checked={checked}
          onCheckedChange={(v) => onChange(v === true)}
          aria-invalid={fehler ? true : undefined}
          aria-describedby={fehler ? `${id}-fehler` : undefined}
          className="mt-0.5"
        />
        <label htmlFor={id} className="cursor-pointer text-fliess leading-snug">{children}</label>
      </div>
      {fehler && <p id={`${id}-fehler`} role="alert" className="mt-1.5 pl-8 text-sm font-medium text-danger">{fehler}</p>}
    </div>
  );
}
