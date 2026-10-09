// Seite „Protokoll“: neueste Einträge zuerst, Filter nach Aktion (?aktion=…) und Nutzer (?nutzer=…).
import { PROTOKOLL_LABEL } from "@/data/admin";
import { protokollLaden } from "@/server/adminKonten";
import { adminPruefen, ok, sicher } from "@/server/http";

export const runtime = "nodejs";

export async function GET(req: Request) {
  return sicher(async () => {
    await adminPruefen("lesen");
    const p = new URL(req.url).searchParams;
    const aktion = p.get("aktion") ?? "";
    return ok(
      await protokollLaden({
        aktion: aktion in PROTOKOLL_LABEL ? aktion : undefined,
        nutzerId: p.get("nutzer")?.slice(0, 60) || undefined,
      }),
    );
  });
}
