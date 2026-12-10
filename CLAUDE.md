# Sparschwabe – Projektkontext für Claude Code

Diese Datei gehört ins Wurzelverzeichnis des Repositories. Claude Code liest sie bei jeder Sitzung automatisch.

## Was Sparschwabe ist

Fundraising-Plattform für Vereine, Schulklassen und Abschlussjahrgänge. Gruppen verkaufen Produkte im Bekanntenkreis vor; je Artikel bleibt ein Gruppenanteil je Produkt (`gruppenanteil` in `src/data/produkte.ts`) bei der Gruppe.

Was als Nächstes kommt und warum: `docs/roadmap.md` und die Issues im Repository.

Ablauf einer Aktion:

1. Kontaktperson legt die Aktion an (`/aktion-starten`) und erhält per Mail den Verwaltungslink (Dashboard) und den Gruppen-Link (`/mitmachen/CODE`) für die WhatsApp-Gruppe.
2. Teilnehmende tragen sich über den Mitmachen-Link ein und bekommen einen persönlichen Bestell-Link.
3. 21 Tage Bestellungen sammeln: nur über persönliche Links und die Haustür-Erfassung im Dashboard. **Jede Bestellung gehört zu einer Person**; einen allgemeinen Sammel-Link zum Bestellen gibt es nicht mehr.
4. Bestellschluss. Das Team kauft genau die bestellte Menge ein und liefert **alles in einer Lieferung an die Kontaktperson**, pro Person vorsortiert.
5. Die Gruppe verteilt und kassiert. Die Kontaktperson zahlt Sparschwabe den Rechnungsbetrag **bar, außerhalb der Website** (Überweisung nur, falls `RECHNUNG_IBAN` gesetzt ist).
6. Das Team vermerkt den Zahlungseingang im internen Bereich und schließt die Aktion ab.

## Produktgrundsätze (nicht verletzen)

- **Keine Online-Zahlung**, kein Checkout, keine Zahlungsdienstleister. Geld fließt nur außerhalb der Website.
- **Eine Lieferung an eine Person** (die Kontaktperson). Kein Versand an einzelne Bestellende.
- **Vollsortiment:** Jede Aktion bietet immer alle Produkte. Keine Auswahl pro Aktion, kein „ausverkauft“, keine Lagerbestände auf der Website.
- **Vorbestellung:** keine Ware vorab, keine Restware.
- **Sortiment im Code:** Produkte und Preise stehen in `src/data/produkte.ts`. Es gibt keine Produktverwaltung im Admin. Preise und Produkte sind derzeit Platzhalter.
- **Kampagnenweg bleibt:** Belohnungsstufen je Aktion (`src/data/types.ts`, `src/lib/berechnungen.ts` → `wegStand`). Geld-Boni (`bonusKasse`) mindern den Rechnungsbetrag der Gruppe.
- **Rechnung an die Gruppe** wird im internen Bereich berechnet und erzeugt; Dashboard der Kontaktperson und Rechnung nutzen dieselbe Berechnung.
- **Datensparsam:** Bestellende nur Name und E-Mail; Teilnehmende nur Vorname und Initial; Minderjährige haben keine eigenen Konten oder E-Mail-Adressen.

## Technik

- Next.js 15 (App Router, React 19), TypeScript, Tailwind 4, Radix-Komponenten in `src/components/ui/`.
- PostgreSQL mit Drizzle ORM. Schema `src/server/schema.ts`, Migrationen in `drizzle/` (`npm run db:generate`), lokal PGlite in `.daten/`.
- Datenzugriff und Geschäftsregeln: `src/server/repo.ts`. Alle abgeleiteten Zahlen: `src/lib/berechnungen.ts` (nie in der Datenbank speichern).
- API-Routen: `src/app/api/` (öffentlich `s/`, `oeffentlich`, `kontakt`; Gruppe `aktionen/`; intern `admin/`). Helfer in `src/server/http.ts`.
- Mails: `src/server/mail.ts` (ohne SMTP landen sie als `.eml` in `postausgang/`).
- Admin-Schutz: `src/middleware.ts`, `src/lib/adminAuth.ts`.
- Konfiguration und Schalter: `src/lib/brand.ts`, `.env.example`.

## Konventionen

- Alle Texte auf der Website sind **Deutsch**, Du-Form gegenüber Gruppen und Bestellenden, klar und kurz. Bezeichner im Code ebenfalls deutsch, wie im Bestand.
- Beträge in Euro als Zahl mit zwei Nachkommastellen rechnen (`cent()` in `berechnungen.ts`), Anzeige über `euro()` aus `src/lib/utils.ts`.
- Preise und Beträge rechnet **immer der Server**; der Client zeigt nur an.
- Jede Schemaänderung bekommt eine Drizzle-Migration. Bestehende Daten müssen erhalten bleiben.
- Neue Abhängigkeiten nur, wenn nötig; vorher kurz begründen.
- Fehler über `Ablehnung` (Status + verständliche deutsche Meldung), nie interne Details an Nutzer.

## Definition of Done (für jedes Arbeitspaket)

- `npm run typecheck` und `npm run build` laufen ohne Fehler.
- Tests (sobald Paket 01 umgesetzt ist) laufen grün; neue Logik hat eigene Tests.
- Bestehende Funktionen funktionieren weiter (Aktion anlegen, sammeln, Dashboard, Admin).
- README ist aktualisiert, wenn sich Bedienung, Konfiguration oder Umgebungsvariablen ändern.
- Am Ende eine kurze Zusammenfassung: was geändert wurde, welche Dateien, was manuell zu prüfen ist.
