import { NextResponse } from "next/server";
import { ADMIN_COOKIE, adminKonfiguriert, erzeugeSitzung, passwortKorrekt } from "@/lib/adminAuth";
import { clientIp, erlaubt } from "@/lib/rateLimit";

export async function POST(req: Request) {
  if (!adminKonfiguriert()) {
    return NextResponse.json({ fehler: "Kein Admin-Passwort konfiguriert (ADMIN_PASSWORT in .env.local, mind. 8 Zeichen)." }, { status: 503 });
  }
  if (!(await erlaubt(`login:${clientIp(req)}`, 10, 15 * 60_000))) {
    return NextResponse.json({ fehler: "Zu viele Versuche. Bitte in 15 Minuten erneut probieren." }, { status: 429 });
  }

  let passwort = "";
  try {
    const body = await req.json();
    passwort = typeof body?.passwort === "string" ? body.passwort.slice(0, 200) : "";
  } catch {
    return NextResponse.json({ fehler: "Ungültige Anfrage." }, { status: 400 });
  }

  if (!(await passwortKorrekt(passwort))) {
    return NextResponse.json({ fehler: "Passwort ist falsch." }, { status: 401 });
  }

  const sitzung = await erzeugeSitzung();
  if (!sitzung) return NextResponse.json({ fehler: "Anmeldung nicht möglich." }, { status: 500 });

  const res = NextResponse.json({ ok: true });
  res.cookies.set(ADMIN_COOKIE, sitzung.wert, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: sitzung.ablauf,
  });
  return res;
}
