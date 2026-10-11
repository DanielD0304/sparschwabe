// Für src/instrumentation.ts (onRequestError): Fehler außerhalb von sicher() loggen und melden (Paket 16).
import { meldeFehler } from "./fehlerbericht";
import { fehlerInfo, log } from "./log";

export async function meldeRequestFehler(fehler: unknown, kontext: { routePath?: string; routeType?: string }) {
  log("fehler", "anfrage_fehler", { route: kontext.routePath ?? null, art: kontext.routeType ?? null, fehler: fehlerInfo(fehler) });
  await meldeFehler(fehler, { quelle: "render", route: kontext.routePath });
}
