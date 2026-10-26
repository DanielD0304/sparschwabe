"use client";

import { Check, Loader2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useBotSchutz } from "@/components/BotSchutz";
import { Button } from "@/components/ui/button";
import { Feld, Input } from "@/components/ui/form";
import { Card, Container, Seitenkopf } from "@/components/ui/misc";
import { Hinweis } from "@/components/ui/hinweis";
import { apiSenden } from "@/lib/useApi";

// „Link verloren?“: Aktionscode + E-Mail der Kontaktperson → neuer Verwaltungslink per Mail. Die Antwort ist immer neutral.
export function LinkAnfordernFormular({ code: start }: { code: string }) {
  const [code, setCode] = useState(start);
  const [email, setEmail] = useState("");
  const [fehler, setFehler] = useState<{ code?: string; email?: string }>({});
  const [status, setStatus] = useState<"offen" | "sendet" | "fertig">("offen");
  const [meldung, setMeldung] = useState<string | null>(null);
  const [serverFehler, setServerFehler] = useState<string | null>(null);
  const bot = useBotSchutz();

  const senden = async (e: React.FormEvent) => {
    e.preventDefault();
    const f: typeof fehler = {};
    if (!/^[A-Za-z0-9]{3,12}$/.test(code.trim())) f.code = "Bitte den Aktionscode eingeben (steht in eurer ersten Mail, z. B. TSV7K2).";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) f.email = "Diese E-Mail-Adresse sieht nicht vollständig aus.";
    setFehler(f);
    if (Object.keys(f).length) return;
    setStatus("sendet");
    setServerFehler(null);
    try {
      const antwort = await apiSenden<{ meldung: string }>("/api/verwaltungslink", "POST", { code: code.trim(), email: email.trim(), ...bot.felder() });
      setMeldung(antwort.meldung);
      setStatus("fertig");
    } catch (err) {
      setServerFehler(err instanceof Error ? err.message : "Das hat nicht geklappt.");
      setStatus("offen");
    }
  };

  return (
    <>
      <Seitenkopf
        eyebrow="Dashboard"
        titel="Verwaltungslink verloren?"
        intro="Gib den Aktionscode und die E-Mail-Adresse der Kontaktperson ein. Stimmt beides, schicken wir einen neuen Link – der alte funktioniert dann nicht mehr."
      />
      <Container className="max-w-xl py-12">
        {status === "fertig" ? (
          <Card className="text-center" role="status">
            <div className="mx-auto grid size-12 place-items-center rounded-full bg-money-soft"><Check className="size-6 text-money" aria-hidden /></div>
            <p className="mt-3 text-lg font-semibold">{meldung}</p>
            <p className="mt-2 text-sm text-ink-muted">Keine Mail bekommen? Schau im Spam-Ordner nach oder <Link href="/kontakt" className="font-semibold text-primary hover:underline">schreib uns</Link>.</p>
          </Card>
        ) : (
          <Card>
            <form noValidate onSubmit={senden} className="space-y-5">
              {bot.feld}
              <Feld id="l-code" label="Aktionscode" fehler={fehler.code}>
                <Input value={code} onChange={(e) => { setCode(e.target.value.toUpperCase()); setFehler((x) => ({ ...x, code: undefined })); }} autoCapitalize="characters" autoComplete="off" />
              </Feld>
              <Feld id="l-email" label="E-Mail der Kontaktperson" fehler={fehler.email}>
                <Input type="email" value={email} onChange={(e) => { setEmail(e.target.value); setFehler((x) => ({ ...x, email: undefined })); }} autoComplete="email" />
              </Feld>
              {serverFehler && <Hinweis ton="fehler">{serverFehler}</Hinweis>}
              <Button type="submit" size="lg" className="w-full sm:w-auto" disabled={status === "sendet"}>
                {status === "sendet" ? <><Loader2 className="animate-spin" /> Wird gesendet …</> : "Neuen Link anfordern"}
              </Button>
            </form>
          </Card>
        )}
        <p className="mt-6 text-center text-sm text-ink-muted">
          Ihr habt im Dashboard ein Passwort festgelegt?{" "}
          <Link href={`/aktion/anmelden${code.trim() ? `?code=${encodeURIComponent(code.trim())}` : ""}`} className="font-semibold text-primary hover:underline">Mit Aktionscode und Passwort anmelden</Link>
        </p>
      </Container>
    </>
  );
}
