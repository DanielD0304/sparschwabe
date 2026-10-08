// Gemeinsame Helfer für die API-Routen: Antworten, Fehler, Zugriffsprüfung.
import { timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { ADMIN_COOKIE, sitzungGueltig } from "@/lib/adminAuth";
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

export function begrenzt(req: Request, name: string, max: number, fensterMs: number) {
  return !erlaubt(`${name}:${clientIp(req)}`, max, fensterMs);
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
