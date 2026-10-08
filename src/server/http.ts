// Gemeinsame Helfer für die API-Routen: Antworten, Fehler, Zugriffsprüfung.
import { timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { ADMIN_COOKIE, sitzungGueltig } from "@/lib/adminAuth";
import { type BotFormular, DAUER, HONIGTOPF, MINDEST_DAUER } from "@/lib/botSchutz";
import { clientIp, erlaubt } from "@/lib/rateLimit";
import { Ablehnung } from "./repo";

export const ok = <T,>(daten: T, status = 200) =>
  NextResponse.json(daten, { status, headers: { "Cache-Control": "no-store" } });

export const fehler = (status: number, text: string) =>
  NextResponse.json({ fehler: text }, { status, headers: { "Cache-Control": "no-store" } });

// Wandelt erwartete Ablehnungen in saubere Antworten, alles andere in 500 (mit Log).
export async function sicher(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof Ablehnung) return fehler(e.status, e.message);
    console.error("[api]", e);
    return fehler(500, "Da ist etwas schiefgelaufen. Bitte später noch einmal versuchen.");
  }
}

export async function istAdmin(): Promise<boolean> {
  return sitzungGueltig((await cookies()).get(ADMIN_COOKIE)?.value);
}

// Dashboard-Zugriff: Verwaltungslink (Token) der Aktion oder Admin-Sitzung.
export async function darfVerwalten(token: string | null | undefined, sollToken: string): Promise<boolean> {
  if (token && token.length === sollToken.length && timingSafeEqual(Buffer.from(token), Buffer.from(sollToken))) return true;
  return istAdmin();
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
