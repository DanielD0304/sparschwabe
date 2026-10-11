// Löschfrist anwenden – vom Cron des Hosters aufgerufen (Vercel Cron oder Coolify, siehe README).
// Geschützt über CRON_SECRET: Anfrage mit Kopfzeile „Authorization: Bearer <CRON_SECRET>“ (Vercel setzt sie selbst).
import { protokollieren } from "@/server/adminKonten";
import { log } from "@/server/log";
import { cronBerechtigt, fehler, ok, sicher } from "@/server/http";
import { loeschfristAnwenden } from "@/server/loeschen";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function ausfuehren(req: Request) {
  return sicher(async () => {
    if (!cronBerechtigt(req)) return fehler(401, "Nicht berechtigt.");
    const ergebnis = await loeschfristAnwenden();
    log("info", "cron_loeschen", { ergebnis });
    await protokollieren(null, "loeschfrist_angewendet", { details: ergebnis }); // im Protokoll als „System“
    return ok(ergebnis);
  });
}

export const GET = ausfuehren; // Vercel Cron ruft mit GET auf
export const POST = ausfuehren;
