"use client";

import { Check, Loader2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useBotSchutz } from "@/components/BotSchutz";
import { Button } from "@/components/ui/button";
import { Feld, Input, Textarea } from "@/components/ui/form";
import { Card, Container, Seitenkopf } from "@/components/ui/misc";
import { Fehlerzustand } from "@/components/ui/zustaende";
import { apiSenden } from "@/lib/useApi";

type Felder = { name: string; email: string; gruppe: string; nachricht: string };

export function KontaktFormular() {
  const [f, setF] = useState<Felder>({ name: "", email: "", gruppe: "", nachricht: "" });
  const [fehler, setFehler] = useState<Partial<Felder>>({});
  const [status, setStatus] = useState<"offen" | "sendet" | "fertig" | "fehler">("offen");
  const bot = useBotSchutz();

  const set = (k: keyof Felder, v: string) => {
    setF((x) => ({ ...x, [k]: v }));
    setFehler((e) => ({ ...e, [k]: undefined }));
  };

  const senden = async (e: React.FormEvent) => {
    e.preventDefault();
    const neu: Partial<Felder> = {};
    if (f.name.trim().length < 2) neu.name = "Bitte gebt euren Namen an.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email)) neu.email = "Diese E-Mail-Adresse sieht nicht vollständig aus.";
    if (f.nachricht.trim().length < 10) neu.nachricht = "Ein, zwei Sätze helfen uns weiter (mind. 10 Zeichen).";
    setFehler(neu);
    if (Object.keys(neu).length) return;
    setStatus("sendet");
    try {
      await apiSenden("/api/kontakt", "POST", { name: f.name.trim(), email: f.email.trim(), gruppe: f.gruppe.trim(), nachricht: f.nachricht.trim(), ...bot.felder() });
      setStatus("fertig");
    } catch {
      setStatus("fehler");
    }
  };

  return (
    <>
      <Seitenkopf eyebrow="Kontakt" titel="Fragen? Schreibt uns." intro="Wir melden uns in der Regel am nächsten Werktag." />
      <Container className="max-w-2xl py-12">
        {status === "fertig" ? (
          <Card className="text-center" role="status">
            <div className="mx-auto grid size-12 place-items-center rounded-full bg-money-soft"><Check className="size-6 text-money" aria-hidden /></div>
            <h2 className="mt-3 text-2xl font-bold">Danke, {f.name.split(" ")[0]}!</h2>
            <p className="mt-2 text-ink-muted">
              Eure Nachricht ist bei uns angekommen. Wir melden uns in der Regel am nächsten Werktag.
            </p>
            <Button variant="secondary" className="mt-5" onClick={() => { setF({ name: "", email: "", gruppe: "", nachricht: "" }); setStatus("offen"); }}>
              Weitere Nachricht
            </Button>
          </Card>
        ) : (
          <Card>
            <form noValidate onSubmit={senden} className="space-y-5">
              {bot.feld}
              <div className="grid gap-5 sm:grid-cols-2">
                <Feld id="k-name" label="Name" fehler={fehler.name}>
                  <Input value={f.name} onChange={(e) => set("name", e.target.value)} autoComplete="name" />
                </Feld>
                <Feld id="k-email" label="E-Mail" fehler={fehler.email}>
                  <Input type="email" value={f.email} onChange={(e) => set("email", e.target.value)} autoComplete="email" />
                </Feld>
              </div>
              <Feld id="k-gruppe" label="Verein / Schule / Jahrgang" optional>
                <Input value={f.gruppe} onChange={(e) => set("gruppe", e.target.value)} />
              </Feld>
              <Feld id="k-nachricht" label="Eure Nachricht" fehler={fehler.nachricht}>
                <Textarea value={f.nachricht} onChange={(e) => set("nachricht", e.target.value)} />
              </Feld>
              {status === "fehler" && <Fehlerzustand titel="Nicht gespeichert" text="Bitte versucht es noch einmal." />}
              <p className="text-sm text-ink-muted">
                Wir nutzen eure Angaben nur, um zu antworten. Mehr dazu in der{" "}
                <Link href="/datenschutz" className="font-semibold text-primary hover:underline">Datenschutzerklärung</Link>.
              </p>
              <Button type="submit" size="lg" className="w-full sm:w-auto" disabled={status === "sendet"}>
                {status === "sendet" ? <><Loader2 className="animate-spin" /> Wird gesendet …</> : "Nachricht senden"}
              </Button>
            </form>
          </Card>
        )}
      </Container>
    </>
  );
}
