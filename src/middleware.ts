import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_COOKIE, sitzungGueltig } from "@/lib/adminAuth";

// Interner Bereich: ohne gültige Sitzung geht es zur Anmeldung.
export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  if (pathname === "/admin/login") return NextResponse.next();

  if (await sitzungGueltig(req.cookies.get(ADMIN_COOKIE)?.value)) {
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

// Node-Runtime: Umgebungsvariablen werden zur Laufzeit gelesen (nicht beim Build eingebacken).
export const config = { matcher: ["/admin", "/admin/:path*"], runtime: "nodejs" };
