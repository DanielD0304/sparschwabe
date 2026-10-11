// Gemeinsame Helfer für die API-Routen: Antworten, Fehler, Zugriffsprüfung.
import { timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers";
import { NextResponse } from "next/server";
import { type AdminNutzer, type Berechtigung, darf } from "@/data/admin";
import { ADMIN_COOKIE, sitzungsFormat } from "@/lib/adminAuth";
import { type BotFormular, DAUER, HONIGTOPF, MINDEST_DAUER } from "@/lib/botSchutz";
import { clientIp, erlaubt } from "@/lib/rateLimit";
import { nutzerZurSitzung } from "./adminKonten";
import { meldeFehler } from "./fehlerbericht";
import { fehlerInfo, log, mitAnfrage, neueAnfrageId } from "./log";
import { Ablehnung } from "./repo";

export const ok = <T,>(daten: T, status = 200) =>
  NextResponse.json(daten, { status, headers: { "Cache-Control": "no-store" } });

export const fehler = (status: number, text: string) =>
  NextResponse.json({ fehler: text }, { status, headers: { "Cache-Control": "no-store" } });

// Wandelt erwartete Ablehnungen in saubere Antworten, alles andere in 500. Jede Anfrage bekommt eine Anfrage-ID
// (Kopfzeile X-Anfrage-Id, in Logs und Fehlerberichten); unerwartete Fehler werden bereinigt geloggt und gemeldet.
export async function sicher(fn: () => Promise<Response>): Promise<Response> {
  const anfrageId = await anfrageIdLesen();
  const res = await mitAnfrage(anfrageId, async () => {
    try {
      return await fn();
    } catch (e) {
      if (e instanceof Ablehnung) return fehler(e.status, e.message);
      log("fehler", "api_fehler", { fehler: fehlerInfo(e) });
      await meldeFehler(e, { quelle: "server", anfrageId });
      return fehler(500, `Da ist etwas schiefgelaufen. Bitte später noch einmal versuchen. (Fehlernummer ${anfrageId})`);
    }
  });
  try {
    res.headers.set("X-Anfrage-Id", anfrageId);
  } catch {
    // unveränderliche Kopfzeilen (z. B. Response.redirect) – dann ohne
  }
  return res;
}

// Vom Proxy/Hoster mitgegebene ID übernehmen (Vercel, Traefik/Coolify), sonst eine neue.
async function anfrageIdLesen(): Promise<string> {
  try {
    const h = await headers();
    const id = h.get("x-request-id") ?? h.get("x-vercel-id");
    if (id && /^[\w:.-]{6,100}$/.test(id)) return id;
  } catch {
    // außerhalb einer Anfrage (Tests)
  }
  return neueAnfrageId();
}

// Angemeldetes, aktives Konto des internen Bereichs (Sitzung aus der Datenbank) oder null.
export async function aktuellerAdmin(): Promise<AdminNutzer | null> {
  const wert = (await cookies()).get(ADMIN_COOKIE)?.value;
  return sitzungsFormat(wert) ? nutzerZurSitzung(wert) : null;
}

// Für API-Routen: ohne Sitzung 401, mit zu kleiner Rolle 403 (über sicher() als Antwort).
export async function adminPruefen(berechtigung: Berechtigung): Promise<AdminNutzer> {
  const nutzer = await aktuellerAdmin();
  if (!nutzer) throw new Ablehnung(401, "Bitte anmelden.");
  if (!darf(nutzer.rolle, berechtigung)) throw new Ablehnung(403, "Dafür fehlt dir die Berechtigung.");
  return nutzer;
}

// Dashboard-Zugriff: Verwaltungslink (Token) der Aktion oder Admin-Sitzung. Schreiben über die Admin-Sitzung
// (ohne Verwaltungslink) braucht mindestens die Rolle „team“.
export async function darfVerwalten(token: string | null | undefined, sollToken: string, art: "lesen" | "schreiben" = "schreiben"): Promise<boolean> {
  if (verwaltungslinkGueltig(token, sollToken)) return true;
  const nutzer = await aktuellerAdmin();
  if (!nutzer) return false;
  if (art === "schreiben" && !darf(nutzer.rolle, "team")) throw new Ablehnung(403, "Dafür fehlt dir die Berechtigung.");
  return true;
}

// Nur der Verwaltungslink selbst, ohne Admin-Sitzung als Ersatz (z. B. Übergabe-Haken, Paket 13: Sache der Gruppe).
export function verwaltungslinkGueltig(token: string | null | undefined, sollToken: string): boolean {
  return !!token && token.length === sollToken.length && timingSafeEqual(Buffer.from(token), Buffer.from(sollToken));
}

// Cron-Routen (Löschfrist, Erinnerungen): Kopfzeile „Authorization: Bearer <CRON_SECRET>“ (Vercel setzt sie selbst).
// Ohne CRON_SECRET (mind. 16 Zeichen) lehnen alle Cron-Routen ab.
export function cronBerechtigt(req: Request): boolean {
  const geheim = process.env.CRON_SECRET;
  if (!geheim || geheim.length < 16) return false;
  const soll = Buffer.from(`Bearer ${geheim}`);
  const ist = Buffer.from(req.headers.get("authorization") ?? "");
  return ist.length === soll.length && timingSafeEqual(ist, soll);
}

export async function begrenzt(req: Request, name: string, max: number, fensterMs: number) {
  return !(await erlaubt(`${name}:${clientIp(req)}`, max, fensterMs));
}

// Bot-Schutz (siehe src/lib/botSchutz.ts). „honigtopf“ → still ablehnen (Antwort wirkt erfolgreich, nichts speichern).
// Zu schnell oder ohne Zeitangabe → sichtbare Ablehnung, die ein Mensch durch erneutes Senden löst.
export function botPruefung(b: Record<string, unknown>, formular: BotFormular): "honigtopf" | null {
  if (typeof b[HONIGTOPF] === "string" && b[HONIGTOPF].trim() !== "") return "honigtopf";
  const dauer = Number(b[DAUER]);
  if (!Number.isFinite(dauer) || dauer < MINDEST_DAUER[formular]) {
    throw new Ablehnung(400, "Das ging gerade sehr schnell. Bitte prüfe deine Angaben und sende noch einmal (falls es wieder nicht klappt: Seite neu laden).");
  }
  return null;
}

export async function jsonBody(req: Request): Promise<Record<string, unknown>> {
  try {
    const b = await req.json();
    return b && typeof b === "object" ? (b as Record<string, unknown>) : {};
  } catch {
    throw new Ablehnung(400, "Ungültige Anfrage.");
  }
}

export const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
