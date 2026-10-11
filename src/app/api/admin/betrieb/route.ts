// Betrieb (Paket 16): Umgebung, Version, Datenbank, Fehlerdienst, Konfigurationshinweise und Mail-Protokoll.
// POST (Rolle admin): Testfehler auslösen (prüft den Fehlerdienst und die Bereinigung) oder Testmail an das eigene Konto.
import { protokollieren } from "@/server/adminKonten";
import { betriebLaden, TESTFEHLER_TEXT } from "@/server/betrieb";
import { fehlerberichteAktiv } from "@/server/fehlerbericht";
import { adminPruefen, jsonBody, ok, sicher } from "@/server/http";
import { sendeMailSicher, testMail } from "@/server/mail";
import { Ablehnung } from "@/server/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return sicher(async () => {
    await adminPruefen("lesen");
    return ok(await betriebLaden({ nurFehler: new URL(req.url).searchParams.get("nurFehler") === "1" }));
  });
}

export async function POST(req: Request) {
  return sicher(async () => {
    const nutzer = await adminPruefen("admin");
    const b = await jsonBody(req);
    if (b.aktion === "testfehler") {
      if (!fehlerberichteAktiv()) throw new Ablehnung(409, "Fehlerberichte sind aus (FEHLER_DSN fehlt oder FEHLERBERICHTE=aus).");
      await protokollieren(nutzer, "testfehler_ausgeloest");
      throw new Error(TESTFEHLER_TEXT); // sicher() loggt, bereinigt und meldet
    }
    if (b.aktion === "testmail") {
      const status = await sendeMailSicher(testMail(nutzer.email));
      await protokollieren(nutzer, "testmail_gesendet", { details: { status } });
      if (status === "fehler") throw new Ablehnung(502, "Die Testmail konnte nicht versendet werden. Details im Mail-Protokoll.");
      return ok({ status });
    }
    throw new Ablehnung(400, "Unbekannte Aktion.");
  });
}
