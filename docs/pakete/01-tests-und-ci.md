# Paket 01 · Testfundament und CI

Phase 1 · deckt TE-01 ab · Voraussetzung für alle weiteren Pakete

## Ziel

Das Projekt bekommt automatisierte Tests und eine CI, damit alle folgenden Pakete abgesichert umgesetzt werden können.

## Anforderungen

1. Test-Framework einrichten (Vitest empfohlen, passt zu TypeScript ohne Babel). Skripte `npm test` und `npm run test:watch`.
2. Tests für `src/lib/berechnungen.ts`:
   - `bestellWerte`: Umsatz, Gruppenanteil, Plattformanteil, unbekannte Produkte werden ignoriert.
   - `aktionKennzahlen`: Summen je Produkt und je Teilnehmer, Sammel-Link-Anteil, Fortschritt.
   - `wegStand`: Stufen werden erst ab Artikelzahl wählbar, erlaubte Spuren, `bonusKasse` und `kostenUns` inklusive Ziel und Top-Verkäufer.
   - `kampagnenBudget`, `aktionPhase`, `rechne`.
3. Tests für `src/server/oeffentlich.ts` → `positionenPruefen` (Mengen 1–20, Zusammenfassen doppelter Produkte, Ablehnung unbekannter Produkte, max. 30 Positionen).
4. Integrationstests für `src/server/repo.ts` gegen eine frische PGlite-Datenbank im Arbeitsspeicher oder einem temporären Ordner: Aktion anlegen, Teilnehmer eintragen (inkl. Dublette), Bestellung speichern, Ablehnung nach Bestellschluss.
5. GitHub-Actions-Workflow `.github/workflows/ci.yml`: bei jedem Push und Pull Request `npm ci`, `npm run typecheck`, `npm test`, `npm run build` (ohne `DATABASE_URL`, mit PGlite).
6. Kurzer Abschnitt „Tests“ im README.

## Nicht im Umfang

- End-to-End-Tests im Browser (kommen bei Bedarf später).
- Änderungen an der Geschäftslogik. Findet ein Test einen Fehler, den Fehler dokumentieren und gezielt beheben.

## Abnahme

- `npm test` läuft lokal und in CI grün.
- Mindestens die oben genannten Funktionen haben Tests.
- Der Build in CI greift auf keine externe Datenbank zu.
