"use client";

import { Loader2, Lock, MailCheck } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Feld, Input } from "@/components/ui/form";
import { Card } from "@/components/ui/misc";
import { Hinweis } from "@/components/ui/hinweis";
import { Checkbox } from "@/components/ui/slider";
import { ANMELDELINK_MINUTEN, GERAET_MERKEN_TAGE } from "@/lib/adminAuth";
import { BRAND } from "@/lib/brand";

// Zwei Schritte: E-Mail-Adresse eingeben → Link aus der Mail öffnen (?t=…) → „Jetzt anmelden“ löst ihn ein.
// Eingelöst wird erst per Klick, damit Mail-Scanner, die Links vorab öffnen, den einmaligen Link nicht verbrauchen.
export function LoginFormular() {
  const params = useSearchParams();
  const schluessel = params.get("t");
  // Nur interne Ziele zulassen (kein Open Redirect).
  const weiter = params.get("weiter");
  const ziel = weiter && weiter.startsWith("/admin") && !weiter.startsWith("//") ? weiter : "/admin";

  return (
    <Card className="w-full max-w-sm">
      <div className="grid size-11 place-items-center rounded-full bg-ink text-white">
        <Lock className="size-5" aria-hidden />
      </div>
      <h1 className="mt-4 text-2xl font-bold">Interner Bereich</h1>
      <p className="mt-1 text-fliess text-ink-muted">{BRAND} – nur für das Team.</p>
      {schluessel ? <LinkEinloesen schluessel={schluessel} ziel={ziel} /> : <LinkAnfordern />}
    </Card>
  );
}

async function senden(url: string, body: unknown): Promise<string | null> {
  try {
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (res.ok) return null;
    const daten = await res.json().catch(() => ({}));
    return daten.fehler ?? "Anmeldung fehlgeschlagen.";
  } catch {
    return "Keine Verbindung zum Server.";
  }
}

function LinkAnfordern() {
  const [email, setEmail] = useState("");
  const [fehler, setFehler] = useState<string | undefined>();
  const [laedt, setLaedt] = useState(false);
  const [gesendet, setGesendet] = useState(false);

  const anfordern = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.includes("@")) {
      setFehler("Bitte deine E-Mail-Adresse eingeben.");
      return;
    }
    setLaedt(true);
    setFehler(undefined);
    const f = await senden("/api/admin/login", { email });
    if (f) setFehler(f);
    else setGesendet(true);
    setLaedt(false);
  };

  if (gesendet) {
    return (
      <div className="mt-6 rounded-feld bg-money-soft p-4 text-fliess" role="status">
        <p className="flex items-center gap-2 font-semibold"><MailCheck className="size-5" aria-hidden /> Schau in dein Postfach</p>
        <p className="mt-1">
          Wenn <strong>{email}</strong> ein Konto hat, kommt gleich eine Mail mit deinem Anmeldelink. Er gilt {ANMELDELINK_MINUTEN} Minuten und nur einmal.
        </p>
        <Button variant="link" className="mt-2 h-auto p-0" onClick={() => setGesendet(false)}>Andere Adresse eingeben</Button>
      </div>
    );
  }

  return (
    <form onSubmit={anfordern} noValidate className="mt-6 space-y-4">
      <Feld id="email" label="E-Mail-Adresse" hinweis="Wir schicken dir einen Anmeldelink – ein Passwort gibt es nicht." fehler={fehler}>
        <Input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
      </Feld>
      <Button type="submit" className="w-full" disabled={laedt}>
        {laedt ? <><Loader2 className="animate-spin" /> Sende …</> : "Anmeldelink schicken"}
      </Button>
    </form>
  );
}

function LinkEinloesen({ schluessel, ziel }: { schluessel: string; ziel: string }) {
  const router = useRouter();
  const [fehler, setFehler] = useState<string | null>(null);
  const [laedt, setLaedt] = useState(false);
  const [merken, setMerken] = useState(true);

  const anmelden = async () => {
    setLaedt(true);
    setFehler(null);
    const f = await senden("/api/admin/login/bestaetigen", { t: schluessel, merken });
    if (!f) {
      router.replace(ziel);
      router.refresh();
      return;
    }
    setFehler(f);
    setLaedt(false);
  };

  return (
    <div className="mt-6 space-y-4">
      {fehler ? (
        <>
          <Hinweis ton="fehler">{fehler}</Hinweis>
          <Button variant="secondary" className="w-full" onClick={() => router.replace("/admin/login")}>Neuen Link anfordern</Button>
        </>
      ) : (
        <>
          <div className="flex items-start gap-3">
            <Checkbox id="merken" checked={merken} onCheckedChange={(v) => setMerken(v === true)} className="mt-0.5" />
            <label htmlFor="merken" className="text-fliess">
              Dieses Gerät merken
              <span className="block text-ink-muted">
                {GERAET_MERKEN_TAGE} Tage angemeldet bleiben, bei jeder Nutzung verlängert. Nur auf deinen eigenen Geräten.
              </span>
            </label>
          </div>
          <Button className="w-full" onClick={anmelden} disabled={laedt} autoFocus>
            {laedt ? <><Loader2 className="animate-spin" /> Melde an …</> : "Jetzt anmelden"}
          </Button>
        </>
      )}
    </div>
  );
}
