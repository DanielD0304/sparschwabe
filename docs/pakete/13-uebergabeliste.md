# Paket 13 · Übergabeliste für die Kontaktperson

Phase 2 · deckt DA-04 ab · setzt Paket 03 und 10 voraus

## Ziel

Nach der Lieferung hilft das Dashboard der Kontaktperson, die Ware zu verteilen und das Geld einzusammeln, ohne eigene Listen zu führen.

## Anforderungen

1. Ab Status `geliefert` erscheint im Dashboard der Abschnitt „Übergabe“.
2. Je Bestellung: Besteller, zugeordnete Person, Produkte, Betrag; zwei Haken „übergeben“ und „kassiert“. Gruppiert nach Teilnehmer (wer was verteilen muss) mit Filter „offen“.
3. Summen oben: zu kassieren gesamt, bereits kassiert, noch offen, Anzahl offener Übergaben.
4. Die Haken speichert der Server (neue Spalten an `bestellungen` oder eigene Tabelle) mit Zeitpunkt; nur über den Verwaltungslink änderbar.
5. Optional: Teilnehmende sehen über ihren persönlichen Link ihre eigene Übergabeliste (nur ihre Bestellungen, Haken nur lesen).
6. Druckansicht der Übergabeliste je Teilnehmer.
7. Hinweis im Dashboard: Der Betrag an Sparschwabe richtet sich nach der Rechnung, nicht danach, wie viel kassiert wurde.

## Abnahme

- Test: Haken lassen sich nur mit gültigem Verwaltungslink setzen.
- Summen stimmen mit der Bestelltabelle überein.
