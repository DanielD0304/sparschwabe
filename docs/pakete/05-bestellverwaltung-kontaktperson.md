# Paket 05 · Bestellverwaltung für die Kontaktperson und neuer Verwaltungslink

Phase 1 · deckt BE-03 und DA-01 ab · setzt Paket 03 und 04 voraus

## Ziel

Die Kontaktperson hat im Dashboard volle Kontrolle über die Bestellungen ihrer Aktion und kann ihren Zugang erneuern, wenn der Link verloren oder weitergeleitet wurde.

## Anforderungen

1. Bestelltabelle im Dashboard (`src/app/(site)/aktion/[code]/BestellTabelle.tsx`):
   - Status je Bestellung (bestätigt, unbestätigt, storniert) mit Filter.
   - Bestellung bearbeiten (Positionen, zugeordnete Person) und stornieren bis Bestellschluss.
   - Unbestätigte Sammel-Link-Bestellungen manuell bestätigen (z. B. nach Rückruf), mit Vermerk „von Kontaktperson bestätigt“.
   - Änderungsverlauf je Bestellung einsehbar (aus Paket 04).
2. Haustür-Bestellungen nachträglich korrigieren.
3. Alle Änderungen über die bestehenden API-Muster mit `darfVerwalten`; Server prüft Phase und Rechte.
4. Verwaltungslink erneuern:
   - Seite „Link verloren?“ (z. B. `/aktion/link-anfordern`): Eingabe Aktionscode und E-Mail der Kontaktperson; stimmt beides, wird ein **neuer** Token erzeugt, der alte ungültig, und der neue Link per Mail verschickt. Antwort immer neutral („Falls die Angaben stimmen, haben wir dir eine Mail geschickt“).
   - Im Dashboard: Button „Verwaltungslink erneuern“ (sperrt den alten sofort).
   - Rate-Limit für die Anforderung.

## Nicht im Umfang

- Mehrere Verwalter je Aktion (Co-Leitung, später).

## Abnahme

- Test: nach Erneuern liefert der alte Token 404, der neue funktioniert.
- Test: Bearbeiten nach Bestellschluss wird abgelehnt.
- Keine Antwort verrät, ob ein Aktionscode existiert.
