# Paket 07 · Sortiment mit Pflichtangaben und Prüfung im Build

Phase 1 · deckt SO-01, SO-02, SO-03 ab · setzt Paket 01 voraus

## Ziel

Produkte bleiben in `src/data/produkte.ts` und lassen sich dort einfach pflegen. Jedes Produkt trägt alle Angaben, die ein Verkauf an Verbraucher braucht, und der Build stoppt, wenn etwas fehlt.

## Anforderungen

1. Typ `Produkt` (`src/data/types.ts`) erweitern:
   - `inhalt` (z. B. „2 Gläser à 250 g“), `grundpreis` (automatisch berechnet aus Menge und Einheit oder als Text), `mwstSatz` (7 oder 19).
   - `hersteller` (Name und Anschrift des Herstellers bzw. Inverkehrbringers).
   - Je nach Kategorie: `zutaten` und `allergene` (Lebensmittel), `inhaltsstoffe` (Kosmetik), `material` und `pflege` (Textil), `sicherheitshinweise` (Kerzen, Flaschen).
   - `bilder` (Pfade unter `public/produkte/`), vorerst optional mit Fallback auf das bestehende SVG-Icon.
   - `imKatalog: boolean` (Standard `true`).
2. Produkte nie löschen: Ein Produkt mit `imKatalog: false` erscheint in keinem Katalog und keiner Bestellauswahl mehr, bleibt aber in bestehenden Bestellungen, Packlisten und Rechnungen lesbar. `getProdukt` findet weiter alle Produkte.
3. Prüfung als Test (läuft in `npm test` und damit in CI):
   - Pflichtfelder je Kategorie vorhanden und nicht leer.
   - `vk > gruppenanteil > 0`, `mwstSatz` ∈ {7, 19}, eindeutige IDs.
   - Bilder, falls angegeben, existieren unter `public/`.
4. Produktseite (`src/app/(site)/produkte/[id]/page.tsx`) zeigt alle Pflichtangaben in einem Abschnitt „Produktdetails“ an; Grundpreis auch in Katalog und Bestellauswahl.
5. Platzhalterwerte für die 9 vorhandenen Produkte eintragen, deutlich als Platzhalter erkennbar (z. B. Hersteller „Platzhalter GmbH“).
6. README-Abschnitt „Produkt ergänzen, ändern, aus dem Katalog nehmen“ mit Beispiel.

## Nicht im Umfang

- Produktverwaltung im Admin.
- Echte Produktfotos (Paket 17).

## Abnahme

- Ein Produkt ohne Allergenangabe in der Kategorie Lebensmittel lässt den Test scheitern.
- Ein Produkt mit `imKatalog: false` ist nicht bestellbar, alte Bestellungen damit werden korrekt angezeigt und berechnet.
- Ein neues Produkt nach README-Anleitung ist in unter 15 Minuten ergänzt.
