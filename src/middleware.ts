import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_COOKIE, cookieOptionen, sitzungsFormat } from "@/lib/adminAuth";
import { sitzungPruefen } from "@/server/adminKonten";

// Interner Bereich: ohne gültige Sitzung eines aktiven Kontos geht es zur Anmeldung.
// Die API-Routen prüfen Sitzung und Rolle zusätzlich selbst (src/server/http.ts → adminPruefen).
export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  if (pathname === "/admin/login") return NextResponse.next();

  const wert = req.cookies.get(ADMIN_COOKIE)?.value;
  const sitzung = sitzungsFormat(wert) ? await sitzungPruefen(wert) : null;
  if (sitzung) {
    const res = NextResponse.next();
    // Gemerktes Gerät: Cookie läuft mit der verlängerten Sitzung mit
    if (sitzung.verlaengertBis) res.cookies.set(ADMIN_COOKIE, wert!, cookieOptionen(sitzung.verlaengertBis));
    res.headers.set("Cache-Control", "no-store");
    res.headers.set("X-Robots-Tag", "noindex, nofollow");
    return res;
  }

  const ziel = req.nextUrl.clone();
  ziel.pathname = "/admin/login";
  ziel.search = `?weiter=${encodeURIComponent(pathname + search)}`;
  // Hinter einem Proxy (Tailscale Funnel, Caddy, Coolify) kennt req.nextUrl nur die interne Adresse
  // (z. B. localhost:3000) – die öffentliche steht in X-Forwarded-Host bzw. Host.
  const host = ersterWert(req.headers.get("x-forwarded-host")) || ersterWert(req.headers.get("host"));
  const proto = ersterWert(req.headers.get("x-forwarded-proto"));
  const passt = /^([a-z0-9.-]+)(?::(\d{1,5}))?$/i.exec(host);
  if (passt) {
    ziel.hostname = passt[1];
    ziel.port = passt[2] ?? "";
  }
  if (proto === "http" || proto === "https") ziel.protocol = `${proto}:`;
  return NextResponse.redirect(ziel);
}

function ersterWert(kopf: string | null): string {
  return kopf?.split(",")[0]?.trim() ?? "";
}

// Node-Runtime: Umgebungsvariablen zur Laufzeit und Zugriff auf die Datenbank (Sitzungen).
export const config = { matcher: ["/admin", "/admin/:path*"], runtime: "nodejs" };
