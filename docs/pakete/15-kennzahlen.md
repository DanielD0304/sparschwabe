# Paket 15 · Kennzahlen im internen Bereich

Phase 2 · deckt AD-07 ab · setzt Paket 03, 10 und 12 voraus

## Ziel

Das Team sieht die Zahlen, die über das Geschäft entscheiden, allen voran die verkauften Artikel je Person.

## Anforderungen

1. Seite „Kennzahlen“ im Admin mit Zeitraumfilter und Filter nach Aktionstyp:
   - Aktionen gestartet, abgeschlossen, storniert je Monat.
   - Artikel je Aktion und **Artikel je teilnehmender Person** (Durchschnitt und Median).
   - Anteil Sammel-Link an Bestellungen und Umsatz.
   - Umwandlung: eingetragene Teilnehmende mit mindestens einer Bestellung.
   - Umsatz, Gruppenanteil, Rechnungsbeträge, offene Beträge.
2. Deckungsbeitrag je Aktion: Rechnungsbetrag netto minus Einkaufskosten minus Kosten des Kampagnenwegs (`wegStand(...).kostenUns`) minus Pack- und Betreuungspauschale. Einkaufspreise und Pauschalen als Konfiguration in `src/data/produkte.ts` bzw. `src/lib/brand.ts`, deutlich als Annahmen gekennzeichnet und nur intern sichtbar.
3. Kampagnenweg-Auswertung: gewählte Spuren je Stufe, Kosten je Kampagne gegen das Budget (`kampagnenBudget`).
4. Beliebteste Produkte (bestehende Liste `topProdukte` erweitern).
5. Export aller Kennzahlen als CSV.
6. Alle Zahlen aus den bestehenden Berechnungsfunktionen ableiten, keine doppelte Logik.

## Abnahme

- Tests für die neuen Kennzahl-Funktionen mit festen Beispieldaten.
- Einkaufspreise erscheinen nirgends außerhalb des internen Bereichs (Test auf öffentliche APIs).
