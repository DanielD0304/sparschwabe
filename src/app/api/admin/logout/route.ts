// Abmelden: Sitzung in der Datenbank löschen und Cookie entfernen.
import { cookies } from "next/headers";
import { ADMIN_COOKIE, sitzungsFormat } from "@/lib/adminAuth";
import { sitzungBeenden } from "@/server/adminKonten";
import { ok, sicher } from "@/server/http";

export const runtime = "nodejs";

export async function POST() {
  return sicher(async () => {
    const wert = (await cookies()).get(ADMIN_COOKIE)?.value;
    if (sitzungsFormat(wert)) await sitzungBeenden(wert);
    const res = ok({ ok: true });
    res.cookies.set(ADMIN_COOKIE, "", { httpOnly: true, path: "/", maxAge: 0 });
    return res;
  });
}
