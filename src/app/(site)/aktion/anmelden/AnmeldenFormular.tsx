"use client";

import { KeyRound, Loader2, LogIn, Mail } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useBotSchutz } from "@/components/BotSchutz";
import { Button } from "@/components/ui/button";
import { Feld, Input } from "@/components/ui/form";
import { Card, Container, Seitenkopf } from "@/components/ui/misc";
import { Hinweis } from "@/components/ui/hinweis";
import { ablage, apiSenden } from "@/lib/useApi";

// „Mein Dashboard“: Anmeldung mit Aktionscode und dem Passwort, das die Kontaktperson im Dashboard festgelegt hat.
// Ohne Passwort oder ohne Mail führt „Link verloren?“ zu einem neuen Verwaltungslink.
export function AnmeldenFormular({ code: start }: { code: string }) {
  const router = useRouter();
  const [code, setCode] = useState(start);
  const [passwort, setPasswort] = useState("");
  const [fehler, setFehler] = useState<{ code?: string; passwort?: string }>({});
  const [serverFehler, setServerFehler] = useState<string | null>(null);
  const [sendet, setSendet] = useState(false);
  const bot = useBotSchutz();

  const anmelden = async (e: React.FormEvent) => {
    e.preventDefault();
    const f: typeof fehler = {};
    if (!/^[A-Za-z0-9]{3,12}$/.test(code.trim())) f.code = "Bitte den Aktionscode eingeben (steht in eurer ersten Mail, z. B. TSV7K2).";
    if (!passwort) f.passwort = "Bitte das Passwort eingeben.";
    setFehler(f);
    if (Object.keys(f).length) return;
    setSendet(true);
    setServerFehler(null);
    try {
      const { code: c, token } = await apiSenden<{ code: string; token: string }>("/api/anmelden", "POST", { code: code.trim(), passwort, ...bot.felder() });
      // Wie nach dem Anlegen: auf diesem Gerät merken, dann ins Dashboard
      ablage.schreiben(`sparschwabe:verwaltung:${c}`, token);
      router.push(`/aktion/${c}?k=${encodeURIComponent(token)}`);
    } catch (err) {
      setServerFehler(err instanceof Error ? err.message : "Die Anmeldung hat nicht geklappt.");
      setSendet(false);
    }
  };

  const codeParam = code.trim() ? `?code=${encodeURIComponent(code.trim().toUpperCase())}` : "";

  return (
    <>
      <Seitenkopf
        eyebrow="Mein Dashboard"
        titel="Anmelden mit eurem Aktionscode"
        intro="Für Kontaktpersonen: Mit Aktionscode und Passwort kommt ihr direkt in euer Dashboard – ohne den Link aus der Mail zu suchen."
      />
      <Container className="max-w-xl space-y-6 py-12">
        <Card>
          <form noValidate onSubmit={anmelden} className="space-y-5">
            {bot.feld}
            <Feld id="a-code" label="Aktionscode" fehler={fehler.code}>
              <Input
                value={code}
                onChange={(e) => { setCode(e.target.value.toUpperCase()); setFehler((x) => ({ ...x, code: undefined })); }}
                autoCapitalize="characters"
                autoComplete="username"
                spellCheck={false}
              />
            </Feld>
            <Feld id="a-passwort" label="Passwort" fehler={fehler.passwort}>
              <Input type="password" value={passwort} onChange={(e) => { setPasswort(e.target.value); setFehler((x) => ({ ...x, passwort: undefined })); }} autoComplete="current-password" />
            </Feld>
            {serverFehler && <Hinweis ton="fehler">{serverFehler}</Hinweis>}
            <Button type="submit" size="lg" className="w-full" disabled={sendet}>
              {sendet ? <><Loader2 className="animate-spin" /> Wird geprüft …</> : <><LogIn /> Zum Dashboard</>}
            </Button>
          </form>
        </Card>

        <div className="grid gap-4 sm:grid-cols-2">
          <Card>
            <p className="flex items-center gap-2 font-bold"><Mail className="size-5 text-primary" aria-hidden /> Link verloren?</p>
            <p className="mt-1 text-sm text-ink-muted">Mail gelöscht oder nicht mehr da? Mit Aktionscode und E-Mail der Kontaktperson schicken wir euch einen neuen Verwaltungslink.</p>
            <Button asChild variant="secondary" className="mt-3 w-full"><Link href={`/aktion/link-anfordern${codeParam}`}>Neuen Link anfordern</Link></Button>
          </Card>
          <Card>
            <p className="flex items-center gap-2 font-bold"><KeyRound className="size-5 text-primary" aria-hidden /> Noch kein Passwort?</p>
            <p className="mt-1 text-sm text-ink-muted">
              Öffnet euer Dashboard einmal über den Link aus der Mail und legt dort unter „Anmelden ohne Mail-Link“ ein Passwort fest.
              Danach reicht diese Seite.
            </p>
          </Card>
        </div>
      </Container>
    </>
  );
}
