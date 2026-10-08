"use client";

import { Loader2, Lock } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Feld, Input } from "@/components/ui/form";
import { Card } from "@/components/ui/misc";
import { BRAND } from "@/lib/brand";

export function LoginFormular() {
  const router = useRouter();
  const params = useSearchParams();
  const [passwort, setPasswort] = useState("");
  const [fehler, setFehler] = useState<string | undefined>();
  const [laedt, setLaedt] = useState(false);

  // Nur interne Ziele zulassen (kein Open Redirect).
  const weiter = params.get("weiter");
  const ziel = weiter && weiter.startsWith("/admin") && !weiter.startsWith("//") ? weiter : "/admin";

  const anmelden = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwort) {
      setFehler("Bitte Passwort eingeben.");
      return;
    }
    setLaedt(true);
    setFehler(undefined);
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passwort }),
      });
      if (res.ok) {
        router.replace(ziel);
        router.refresh();
        return;
      }
      const daten = await res.json().catch(() => ({}));
      setFehler(daten.fehler ?? "Anmeldung fehlgeschlagen.");
    } catch {
      setFehler("Keine Verbindung zum Server.");
    }
    setLaedt(false);
  };

  return (
    <Card className="w-full max-w-sm">
      <div className="grid size-11 place-items-center rounded-full bg-ink text-white">
        <Lock className="size-5" aria-hidden />
      </div>
      <h1 className="mt-4 text-2xl font-bold">Interner Bereich</h1>
      <p className="mt-1 text-[15px] text-ink-muted">{BRAND} – nur für das Team.</p>
      <form onSubmit={anmelden} noValidate className="mt-6 space-y-4">
        <Feld id="passwort" label="Passwort" fehler={fehler}>
          <Input type="password" autoComplete="current-password" value={passwort} onChange={(e) => setPasswort(e.target.value)} autoFocus />
        </Feld>
        <Button type="submit" className="w-full" disabled={laedt}>
          {laedt ? <><Loader2 className="animate-spin" /> Prüfe …</> : "Anmelden"}
        </Button>
      </form>
    </Card>
  );
}
