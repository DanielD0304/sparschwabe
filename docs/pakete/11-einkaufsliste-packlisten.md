# Paket 11 · Sammel-Einkaufsliste und Packlisten

Phase 2 · deckt AD-04 ab · setzt Paket 03 und 10 voraus

## Ziel

Nach dem Bestellschluss weiß das Team auf einen Blick, was eingekauft und wie gepackt werden muss, auch über mehrere Aktionen hinweg.

## Anforderungen

1. Seite „Einkauf“ im Admin: Zeitraum oder Auswahl von Aktionen mit Status `bestellschluss`; Summe je Produkt über alle gewählten Aktionen, aufgeteilt nach Aktion. Export als CSV und als druckbare Seite.
2. Packliste je Aktion (druckbar, A4): Kopf mit Gruppe, Kontaktperson, Lieferadresse, Liefertermin; dann je Teilnehmer ein Block mit Produkten und Mengen, darunter die Sammel-Link-Bestellungen ohne Zuordnung. Optional eine Seite je Teilnehmer als Beilage für die Tüte.
3. Etiketten-Export je Teilnehmer (Name, Aktionscode, Anzahl Artikel) als CSV für Etikettendrucker.
4. Nur bestätigte, nicht stornierte Bestellungen (Paket 03).
5. Lieferadresse der Kontaktperson als neues Feld an der Aktion (beim Anlegen optional, vor Bestellschluss Pflicht; Erinnerung per Mail, falls sie fehlt).

## Nicht im Umfang

- Lagerverwaltung, Lieferantenverwaltung (bewusst außerhalb der Website).

## Abnahme

- Test: Summe der Einkaufsliste = Summe aller Packlisten der gewählten Aktionen.
- Packliste passt beim Drucken sauber auf A4 (Druck-CSS).
