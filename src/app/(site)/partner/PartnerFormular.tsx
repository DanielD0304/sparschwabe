"use client";

import { Check, Loader2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useBotSchutz } from "@/components/BotSchutz";
import { Button } from "@/components/ui/button";
import { Feld, Input, Select, Textarea } from "@/components/ui/form";
import { Card } from "@/components/ui/misc";
import { Fehlerzustand } from "@/components/ui/zustaende";
import { PARTNER_ANGEBOTE, PARTNER_KATEGORIEN, PFLICHTANGABEN, type PartnerAngebot, type PflichtangabenStand } from "@/lib/anfragen";
import { apiSenden } from "@/lib/useApi";
import { cn } from "@/lib/utils";

type Felder = {
  firma: string;
  name: string;
  email: string;
  telefon: string;
  website: string;
  angebot: PartnerAngebot | "";
  kategorie: string;
  pflichtangaben: PflichtangabenStand;
  nachricht: string;
};
type Fehler = Partial<Record<keyof Felder, string>>;
const LEER: Felder = { firma: "", name: "", email: "", telefon: "", website: "", angebot: "", kategorie: "Sonstiges", pflichtangaben: "nein", nachricht: "" };

export function PartnerFormular() {
  const [f, setF] = useState<Felder>(LEER);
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
    if (f.firma.trim().length < 2) neu.firma = "Bitte gib den Namen des Unternehmens an.";
    if (f.name.trim().length < 2) neu.name = "Bitte gib eine Ansprechperson an.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email)) neu.email = "Diese E-Mail-Adresse sieht nicht vollständig aus.";
    if (!f.angebot) neu.angebot = "Bitte wähle, was du uns anbieten möchtest.";
    if (f.nachricht.trim().length < 20) neu.nachricht = "Bitte beschreib dein Angebot in ein paar Sätzen (mind. 20 Zeichen).";
    setFehler(neu);
    if (Object.keys(neu).length) return;
    setStatus("sendet");
    setServerFehler(null);
    try {
      await apiSenden("/api/anfragen", "POST", {
        art: "partner",
        firma: f.firma.trim(),
        name: f.name.trim(),
        email: f.email.trim(),
        telefon: f.telefon.trim(),
        website: f.website.trim(),
        angebot: f.angebot,
        ...(f.angebot === "produkt" && { kategorie: f.kategorie, pflichtangaben: f.pflichtangaben }),
        nachricht: f.nachricht.trim(),
        ...bot.felder(),
      });
      setStatus("fertig");
    } catch (err) {
      setServerFehler(err instanceof Error ? err.message : null);
      setStatus("fehler");
    }
  };

  if (status === "fertig") {
    return (
      <Card className="text-center" role="status">
        <div className="mx-auto grid size-12 place-items-center rounded-full bg-money-soft"><Check className="size-6 text-money" aria-hidden /></div>
        <h2 className="mt-3 text-2xl font-bold">Danke für eure Anfrage!</h2>
        <p className="mt-2 text-ink-muted">Wir schauen uns euer Angebot an und melden uns, wenn es zu uns passt.</p>
      </Card>
    );
  }

  return (
    <Card>
      <h2 className="text-2xl font-bold">Angebot schicken</h2>
      <form noValidate onSubmit={senden} className="mt-5 space-y-5">
        {bot.feld}
        <Feld id="p-firma" label="Unternehmen" fehler={fehler.firma}>
          <Input value={f.firma} onChange={(e) => set("firma", e.target.value)} autoComplete="organization" maxLength={160} />
        </Feld>
        <div className="grid gap-5 sm:grid-cols-2">
          <Feld id="p-name" label="Ansprechperson" fehler={fehler.name}>
            <Input value={f.name} onChange={(e) => set("name", e.target.value)} autoComplete="name" maxLength={120} />
          </Feld>
          <Feld id="p-email" label="E-Mail" fehler={fehler.email}>
            <Input type="email" value={f.email} onChange={(e) => set("email", e.target.value)} autoComplete="email" maxLength={200} />
          </Feld>
          <Feld id="p-telefon" label="Telefon" optional>
            <Input type="tel" value={f.telefon} onChange={(e) => set("telefon", e.target.value)} autoComplete="tel" maxLength={40} />
          </Feld>
          <Feld id="p-website" label="Website" optional fehler={fehler.website}>
            <Input value={f.website} onChange={(e) => set("website", e.target.value)} autoComplete="url" inputMode="url" maxLength={200} placeholder="www.beispiel.de" />
          </Feld>
        </div>
        <fieldset aria-describedby={fehler.angebot ? "p-angebot-fehler" : undefined}>
          <legend className="text-fliess font-semibold">Was möchtet ihr anbieten?</legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {(Object.keys(PARTNER_ANGEBOTE) as PartnerAngebot[]).map((a) => (
              <label
                key={a}
                className={cn(
                  "flex cursor-pointer items-center gap-3 rounded-feld border px-4 py-3 font-medium transition-colors has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-primary",
                  f.angebot === a ? "border-primary bg-primary-soft" : "border-line hover:bg-sand/60",
                )}
              >
                <input type="radio" name="angebot" value={a} checked={f.angebot === a} onChange={() => set("angebot", a)} className="size-4 shrink-0 accent-[var(--color-primary)]" />
                {PARTNER_ANGEBOTE[a]}
              </label>
            ))}
          </div>
          {fehler.angebot && <p id="p-angebot-fehler" role="alert" className="mt-1.5 text-sm font-medium text-danger">{fehler.angebot}</p>}
        </fieldset>
        {f.angebot === "produkt" && (
          <div className="grid gap-5 sm:grid-cols-2">
            <Feld id="p-kategorie" label="Kategorie">
              <Select value={f.kategorie} onChange={(e) => set("kategorie", e.target.value)}>
                {PARTNER_KATEGORIEN.map((k) => <option key={k} value={k}>{k}</option>)}
              </Select>
            </Feld>
            <Feld id="p-pflicht" label="Pflichtangaben vorhanden?" hinweis="Hersteller, Inhalt, Zutaten/Allergene bzw. INCI, Pflege …">
              <Select value={f.pflichtangaben} onChange={(e) => set("pflichtangaben", e.target.value as PflichtangabenStand)}>
                {(Object.keys(PFLICHTANGABEN) as PflichtangabenStand[]).map((k) => <option key={k} value={k}>{PFLICHTANGABEN[k]}</option>)}
              </Select>
            </Feld>
          </div>
        )}
        <Feld id="p-nachricht" label="Euer Angebot" hinweis="Was ist es, was kostet es ungefähr, ab welcher Menge liefert ihr?" fehler={fehler.nachricht}>
          <Textarea value={f.nachricht} onChange={(e) => set("nachricht", e.target.value)} maxLength={4000} />
        </Feld>
        {status === "fehler" && <Fehlerzustand titel="Nicht gesendet" text={serverFehler ?? "Bitte versucht es noch einmal."} />}
        <p className="text-sm text-ink-muted">
          Wir nutzen eure Angaben nur, um eure Anfrage zu bearbeiten. Mehr dazu in der{" "}
          <Link href="/datenschutz" className="font-semibold text-primary hover:underline">Datenschutzerklärung</Link>.
        </p>
        <Button type="submit" size="lg" className="w-full sm:w-auto" disabled={status === "sendet"}>
          {status === "sendet" ? <><Loader2 className="animate-spin" /> Wird gesendet …</> : "Angebot schicken"}
        </Button>
      </form>
    </Card>
  );
}
