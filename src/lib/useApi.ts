"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type ApiFehler = { status: number; text: string };

// Lädt JSON von der eigenen API. Mit `intervall` wird regelmäßig nachgeladen (nur wenn der Tab sichtbar ist),
// damit neue Bestellungen von anderen Geräten ohne Neuladen erscheinen.
// `start`/`startFehler`: vom Server schon mitgelieferter Stand (Sammel-Link) – dann ist die Seite sofort bedienbar,
// und es wird erst mit dem nächsten Intervall nachgeladen.
export function useApi<T>(
  url: string | null,
  { intervall, start, startFehler }: { intervall?: number; start?: T | null; startFehler?: ApiFehler | null } = {},
) {
  const vorgeladen = useRef(start != null || startFehler != null);
  const [daten, setDaten] = useState<T | null>(start ?? null);
  const [fehler, setFehler] = useState<ApiFehler | null>(startFehler ?? null);
  const [laedt, setLaedt] = useState(!!url && !vorgeladen.current);
  const aktuell = useRef(url);
  aktuell.current = url;

  const laden = useCallback(async () => {
    if (!url) return;
    try {
      const res = await fetch(url, { cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      if (aktuell.current !== url) return; // veraltete Antwort
      if (!res.ok) {
        setFehler({ status: res.status, text: json.fehler ?? "Laden fehlgeschlagen." });
      } else {
        setDaten(json as T);
        setFehler(null);
      }
    } catch {
      if (aktuell.current === url) setFehler({ status: 0, text: "Keine Verbindung zum Server." });
    } finally {
      if (aktuell.current === url) setLaedt(false);
    }
  }, [url]);

  useEffect(() => {
    if (!url) return;
    if (vorgeladen.current) {
      vorgeladen.current = false; // nur beim ersten Mal; ändert sich die URL, wird normal geladen
    } else {
      setLaedt(true);
      laden();
    }
    if (!intervall) return;
    const id = setInterval(() => {
      if (!document.hidden) laden();
    }, intervall);
    const sichtbar = () => !document.hidden && laden();
    document.addEventListener("visibilitychange", sichtbar);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", sichtbar);
    };
  }, [url, intervall, laden]);

  return { daten, fehler, laedt, neuLaden: laden };
}

// Schreibende Anfrage; wirft einen Error mit der Fehlermeldung des Servers.
export async function apiSenden<T = unknown>(url: string, method: "POST" | "PATCH" | "DELETE", body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new Error("Keine Verbindung zum Server.");
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.fehler ?? "Das hat nicht geklappt.");
  return json as T;
}

// Kleine, fehlertolerante Ablage im Browser (Verwaltungslink, „das bin ich“ auf der Mitmachen-Seite).
export const ablage = {
  lesen<T>(schluessel: string): T | null {
    try {
      const v = localStorage.getItem(schluessel);
      return v ? (JSON.parse(v) as T) : null;
    } catch {
      return null;
    }
  },
  schreiben(schluessel: string, wert: unknown) {
    try {
      localStorage.setItem(schluessel, JSON.stringify(wert));
    } catch {
      /* privater Modus o. Ä. – dann eben ohne Merken */
    }
  },
  loeschen(schluessel: string) {
    try {
      localStorage.removeItem(schluessel);
    } catch {
      /* egal */
    }
  },
};
