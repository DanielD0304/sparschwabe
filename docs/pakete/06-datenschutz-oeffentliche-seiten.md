# Paket 06 · Datenschutz auf öffentlichen Seiten und beim Anlegen

Phase 1 · deckt BE-04, BE-05, RE-03 ab · setzt Paket 01 voraus

## Ziel

Öffentliche Seiten geben keine personenbezogenen Daten preis, Minderjährige sind geschützt, und Bestellende verstehen, worauf sie sich einlassen.

## Anforderungen

1. Teilnehmernamen:
   - Beim Eintragen über den Mitmachen-Link nur Vorname und Initial des Nachnamens erlauben (Eingabe-Hilfe und serverseitige Normalisierung, z. B. „Lena M.“).
   - Öffentliche API (`/api/s/[code]`, `oeffentlicheAktion`) liefert keine Teilnehmer-IDs mehr.
2. Persönliche Bestell-Links: `?t=<id>` durch einen eigenen zufälligen Schlüssel je Teilnehmer ersetzen (neue Spalte, Migration erzeugt Schlüssel für Bestand). Der Server ordnet Bestellungen nur über diesen Schlüssel zu. Alte Links mit ID leiten einmalig weiter, solange die Aktion läuft.
3. Bestellweg (Sammel-Link-Seite `src/app/s/[code]/page.tsx`):
   - Gut sichtbarer Hinweis: „Du bestellst bei {Gruppenname}. Bezahlt wird bei der Übergabe, nicht online. Die Ware bringt dir jemand aus der Gruppe.“
   - Button-Text zentral als Konstante in `src/lib/brand.ts` (Standard „Verbindlich vorbestellen“), damit er nach der Rechtsprüfung an einer Stelle angepasst werden kann.
   - Links zu Datenschutz und Hinweisen für Bestellende direkt am Button.
4. Aktion anlegen (`AktionStartenFlow.tsx`):
   - Pflicht-Checkbox: „Ich bin volljährig und Kontaktperson dieser Aktion.“
   - Bei Typ Schulklasse oder Abschlussjahrgang zusätzlich: „Die Schulleitung ist informiert und einverstanden.“
   - Beide Bestätigungen mit Zeitstempel an der Aktion speichern.
5. Keine Teilnehmernamen in Seitentiteln, Open-Graph-Bildern oder Sitemap.

## Abnahme

- Die Antwort von `/api/s/[code]` enthält keine IDs und keine vollen Nachnamen.
- Test: Bestellung mit falschem oder fremdem Teilnehmerschlüssel wird ohne Zuordnung gespeichert oder abgelehnt (festlegen und testen).
- Anlegen ohne Bestätigungen wird vom Server abgelehnt.
