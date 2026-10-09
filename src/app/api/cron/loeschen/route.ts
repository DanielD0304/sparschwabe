// Löschfrist anwenden – vom Cron des Hosters aufgerufen (Vercel Cron oder Coolify, siehe README).
// Geschützt über CRON_SECRET: Anfrage mit Kopfzeile „Authorization: Bearer <CRON_SECRET>“ (Vercel setzt sie selbst).
import { timingSafeEqual } from "node:crypto";
import { protokollieren } from "@/server/adminKonten";
import { fehler, ok, sicher } from "@/server/http";
import { loeschfristAnwenden } from "@/server/loeschen";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function berechtigt(req: Request): boolean {
  const geheim = process.env.CRON_SECRET;
  if (!geheim || geheim.length < 16) return false;
  const soll = Buffer.from(`Bearer ${geheim}`);
  const ist = Buffer.from(req.headers.get("authorization") ?? "");
  return ist.length === soll.length && timingSafeEqual(ist, soll);
}

async function ausfuehren(req: Request) {
  return sicher(async () => {
    if (!berechtigt(req)) return fehler(401, "Nicht berechtigt.");
    const ergebnis = await loeschfristAnwenden();
    console.info("[loeschen]", JSON.stringify(ergebnis));
    await protokollieren(null, "loeschfrist_angewendet", { details: ergebnis }); // im Protokoll als „System“
    return ok(ergebnis);
  });
}

export const GET = ausfuehren; // Vercel Cron ruft mit GET auf
export const POST = ausfuehren;
