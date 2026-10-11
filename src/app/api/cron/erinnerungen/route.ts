// Tägliche Erinnerungen – vom Cron des Hosters aufgerufen (Vercel Cron oder Coolify, siehe README), geschützt über CRON_SECRET.
// Paket 11: Mail an die Kontaktperson, wenn kurz vor dem Bestellschluss die Lieferadresse noch fehlt (einmal je Aktion).
import { log } from "@/server/log";
import { cronBerechtigt, fehler, ok, sicher } from "@/server/http";
import { lieferadresseErinnerungMail, sendeMailSicher } from "@/server/mail";
import { faelligeAdressErinnerungen } from "@/server/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function ausfuehren(req: Request) {
  return sicher(async () => {
    if (!cronBerechtigt(req)) return fehler(401, "Nicht berechtigt.");
    const faellig = await faelligeAdressErinnerungen();
    for (const { aktion, token } of faellig) await sendeMailSicher(lieferadresseErinnerungMail(aktion, token));
    const ergebnis = { lieferadresse: faellig.length };
    log("info", "cron_erinnerungen", { ergebnis });
    return ok(ergebnis);
  });
}

export const GET = ausfuehren; // Vercel Cron ruft mit GET auf
export const POST = ausfuehren;
