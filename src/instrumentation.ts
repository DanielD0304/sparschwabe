// Next.js meldet hier Fehler, die nicht über sicher() laufen (Seiten, Server-Komponenten, Routen ohne sicher()).
// Paket 16: bereinigt loggen und an den Fehlerdienst melden. Gemeldet wird nur das Routen-Muster (z. B.
// /bestellung/[token]), nicht die aufgerufene Adresse.
export async function register() {}

export async function onRequestError(fehler: unknown, _anfrage: unknown, kontext: { routePath?: string; routeType?: string }) {
  // Next ersetzt NEXT_RUNTIME beim Bauen; so landen die Node-Module nicht im Edge-Bundle.
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { meldeRequestFehler } = await import("./server/requestFehler");
    await meldeRequestFehler(fehler, kontext);
  }
}
