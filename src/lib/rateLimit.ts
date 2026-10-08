// Einfache Begrenzung im Arbeitsspeicher (pro Server-Prozess). Reicht für den Prototyp;
// im Betrieb mit mehreren Instanzen gehört das in einen gemeinsamen Speicher (z. B. Redis).
const fenster = new Map<string, { anzahl: number; bis: number }>();

export function erlaubt(schluessel: string, max: number, fensterMs: number): boolean {
  const jetzt = Date.now();
  const e = fenster.get(schluessel);
  if (!e || e.bis < jetzt) {
    fenster.set(schluessel, { anzahl: 1, bis: jetzt + fensterMs });
    return true;
  }
  e.anzahl++;
  return e.anzahl <= max;
}

export function clientIp(req: Request): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0].trim() || req.headers.get("x-real-ip") || "lokal";
}
