# Paket 04 · Bestellende ändern und stornieren ihre Bestellung

Phase 1 · deckt BE-02 ab · setzt Paket 03 voraus

## Ziel

Wer bestellt hat, kann seine Bestellung bis zum Bestellschluss selbst ansehen, ändern oder stornieren, ohne die Gruppe anschreiben zu müssen.

## Anforderungen

1. Die Seite `/bestellung/[token]` aus Paket 03 bekommt die Aktionen „Bestellung ändern“ und „Bestellung stornieren“, solange die Aktion in der Sammelphase ist.
2. Ändern nutzt dieselbe Produktauswahl wie der Sammel-Link (alle Produkte, Mengen 1–20) und dieselbe Prüfung (`positionenPruefen`).
3. Stornieren setzt `status = storniert` (kein Löschen), Mail an das Team mit dem Hinweis „storniert“.
4. Jede Änderung ersetzt die Positionen und sendet eine aktualisierte Bestätigung an die bestellende Person und einen kurzen Hinweis an das Team.
5. Nach Bestellschluss zeigt die Seite die Bestellung nur noch an, mit Hinweis „Änderungen bitte direkt mit {Gruppenname} klären“.
6. Änderungsprotokoll je Bestellung (Zeitpunkt, alte und neue Positionen) als JSON-Spalte oder eigene Tabelle; sichtbar für Kontaktperson (Paket 05) und Admin.

## Nicht im Umfang

- Ändern von Name oder E-Mail (dafür neu bestellen).

## Abnahme

- Test: Änderung vor Bestellschluss wirkt sich auf alle Kennzahlen aus, nach Bestellschluss abgelehnt.
- Test: stornierte Bestellung zählt nirgends.
- Ungültiger oder fremder Token führt zu einer neutralen „nicht gefunden“-Seite.
