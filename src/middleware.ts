import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_COOKIE, sitzungsFormat } from "@/lib/adminAuth";
import { nutzerZurSitzung } from "@/server/adminKonten";

// Interner Bereich: ohne gültige Sitzung eines aktiven Kontos geht es zur Anmeldung.
// Die API-Routen prüfen Sitzung und Rolle zusätzlich selbst (src/server/http.ts → adminPruefen).
export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  if (pathname === "/admin/login") return NextResponse.next();

  const wert = req.cookies.get(ADMIN_COOKIE)?.value;
  if (sitzungsFormat(wert) && (await nutzerZurSitzung(wert))) {
    const res = NextResponse.next();
    res.headers.set("Cache-Control", "no-store");
    res.headers.set("X-Robots-Tag", "noindex, nofollow");
    return res;
  }

  const ziel = req.nextUrl.clone();
  ziel.pathname = "/admin/login";
  ziel.search = `?weiter=${encodeURIComponent(pathname + search)}`;
  return NextResponse.redirect(ziel);
}

// Node-Runtime: Umgebungsvariablen zur Laufzeit und Zugriff auf die Datenbank (Sitzungen).
export const config = { matcher: ["/admin", "/admin/:path*"], runtime: "nodejs" };
