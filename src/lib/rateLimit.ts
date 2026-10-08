// Begrenzung massenhafter Anfragen. Die Zähler liegen in der Datenbank (Tabelle rate_limits),
// damit die Grenzen auch gelten, wenn mehrere Server-Instanzen laufen. Lokal genauso (PGlite).
import { db } from "@/server/db";
import { zaehlen } from "@/server/zaehler";

export async function erlaubt(schluessel: string, max: number, fensterMs: number): Promise<boolean> {
  return zaehlen(await db(), schluessel, max, fensterMs);
}

// Nur Zeichen, die in IPv4/IPv6-Adressen vorkommen – alles andere ist keine brauchbare Adresse.
const IP = /^[0-9a-fA-F:.]{2,45}$/;
const gueltig = (v: string | null | undefined) => {
  const s = v?.trim();
  return s && IP.test(s) ? s : null;
};

// Client-IP für die Rate-Limits. Reihenfolge:
// 1. IP_KOPFZEILE (Umgebungsvariable), z. B. „cf-connecting-ip“ – wenn der Hoster eine eigene Kopfzeile setzt.
// 2. Auf Vercel: x-vercel-forwarded-for bzw. der erste Eintrag von x-forwarded-for (Vercel überschreibt die Kopfzeile,
//    der Wert kommt also nicht vom Browser).
// 3. Sonst (eigener Proxy): der letzte Eintrag von x-forwarded-for – den hat der eigene Proxy angehängt; weiter vorne
//    stehende Einträge kann der Browser frei erfinden. Danach x-real-ip.
// 4. Nichts davon (lokal ohne Proxy): „lokal“.
export function clientIp(req: Request): string {
  const h = req.headers;
  const eigene = process.env.IP_KOPFZEILE?.trim().toLowerCase();
  if (eigene) return gueltig(h.get(eigene)?.split(",")[0]) ?? "unbekannt";
  const weitergeleitet = (h.get("x-forwarded-for") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  if (process.env.VERCEL) {
    return gueltig(h.get("x-vercel-forwarded-for")?.split(",")[0]) ?? gueltig(weitergeleitet[0]) ?? gueltig(h.get("x-real-ip")) ?? "unbekannt";
  }
  return gueltig(weitergeleitet.at(-1)) ?? gueltig(h.get("x-real-ip")) ?? "lokal";
}
