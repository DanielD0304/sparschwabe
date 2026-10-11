"use client";

// Meldet unbehandelte Fehler im Browser an /api/fehler (Paket 16). Nur eingebunden, wenn Fehlerberichte aktiv sind.
// Gesendet werden Typ, Meldung, Stack und der Seitenpfad ohne Abfrage – keine Formularinhalte, keine Adressen.
import { useEffect } from "react";
import { bereinigen, pfadBereinigen } from "@/lib/bereinigen";

const HOECHSTENS = 5; // je Seitenaufruf

export function FehlerMelder() {
  useEffect(() => {
    let gesendet = 0;
    const melden = (fehler: unknown) => {
      if (gesendet >= HOECHSTENS) return;
      gesendet++;
      const f = fehler instanceof Error ? fehler : new Error(typeof fehler === "string" ? fehler : "Unbekannter Fehler");
      const body = JSON.stringify({
        typ: f.name,
        meldung: bereinigen(f.message, 1000),
        stack: bereinigen(f.stack ?? "", 8000),
        pfad: pfadBereinigen(window.location.pathname),
      });
      fetch("/api/fehler", { method: "POST", headers: { "Content-Type": "application/json" }, body, keepalive: true }).catch(() => {});
    };
    const beiFehler = (e: ErrorEvent) => melden(e.error ?? e.message);
    const beiAblehnung = (e: PromiseRejectionEvent) => melden(e.reason);
    window.addEventListener("error", beiFehler);
    window.addEventListener("unhandledrejection", beiAblehnung);
    return () => {
      window.removeEventListener("error", beiFehler);
      window.removeEventListener("unhandledrejection", beiAblehnung);
    };
  }, []);
  return null;
}
