// Fehler aus dem Browser (Paket 16): FehlerMelder schickt Typ, Meldung, Stack und Seitenpfad hierher; der Server
// bereinigt alles und leitet es an den Fehlerdienst weiter. So spricht der Browser nie selbst mit einem Dienst Dritter.
import { bereinigen, pfadBereinigen } from "@/lib/bereinigen";
import { fehlerberichteAktiv, meldeFehler } from "@/server/fehlerbericht";
import { begrenzt, jsonBody, sicher } from "@/server/http";
import { log } from "@/server/log";

export const runtime = "nodejs";

export async function POST(req: Request) {
  return sicher(async () => {
    if (!fehlerberichteAktiv()) return new Response(null, { status: 204 });
    if (await begrenzt(req, "fehler", 20, 10 * 60_000)) return new Response(null, { status: 429 });
    const b = await jsonBody(req);
    const daten = {
      typ: bereinigen(b.typ, 100) || "Error",
      meldung: bereinigen(b.meldung, 1000),
      stack: typeof b.stack === "string" ? b.stack.slice(0, 8000) : undefined,
    };
    const route = pfadBereinigen(b.pfad);
    log("warn", "client_fehler", { typ: daten.typ, meldung: daten.meldung, route });
    await meldeFehler(daten, { quelle: "client", route });
    return new Response(null, { status: 204 });
  });
}
