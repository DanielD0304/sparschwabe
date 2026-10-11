"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Fehlerzustand } from "@/components/ui/zustaende";

// Unerwarteter Fehler beim Anzeigen einer Seite: derselbe Fehlerzustand wie überall, ohne technische Details.
export default function Fehler({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main id="inhalt" className="mx-auto w-full max-w-xl flex-1 px-4 py-16">
      <Fehlerzustand
        titel="Hier ist etwas schiefgelaufen"
        text="Bitte versuch es noch einmal. Wenn es wieder nicht klappt, schreib uns über die Kontaktseite."
        aktion={
          <div className="flex flex-wrap justify-center gap-2">
            <Button variant="secondary" onClick={() => reset()}>Erneut versuchen</Button>
            <Button asChild variant="ghost"><Link href="/">Zur Startseite</Link></Button>
          </div>
        }
      />
    </main>
  );
}
