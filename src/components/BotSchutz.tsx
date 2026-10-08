"use client";

import { useEffect, useRef, useState } from "react";
import { DAUER, HONIGTOPF } from "@/lib/botSchutz";

// Bot-Schutz für öffentliche Formulare (Erklärung in src/lib/botSchutz.ts).
// Nutzung: const bot = useBotSchutz(); im <form> {bot.feld} rendern und ...bot.felder() an den Request hängen.
export function useBotSchutz() {
  const geoeffnet = useRef<number | null>(null);
  const [falle, setFalle] = useState("");

  useEffect(() => {
    geoeffnet.current ??= performance.now();
  }, []);

  const felder = () => ({
    [HONIGTOPF]: falle,
    [DAUER]: geoeffnet.current === null ? 0 : Math.round(performance.now() - geoeffnet.current),
  });

  // Für Menschen unsichtbar und nicht per Tab erreichbar; Screenreader überspringen es (aria-hidden).
  const feld = (
    <div aria-hidden="true" className="absolute -left-[10000px] top-auto size-px overflow-hidden">
      <label>
        Bitte leer lassen
        <input type="text" name="hp_nicht_ausfuellen" tabIndex={-1} autoComplete="off" value={falle} onChange={(e) => setFalle(e.target.value)} />
      </label>
    </div>
  );

  return { feld, felder };
}
