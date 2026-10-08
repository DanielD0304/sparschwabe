# Paket 14 · Start-Assistent und Druckmaterial

Phase 2 · deckt DA-02, DA-03 ab · setzt Paket 06 voraus

## Ziel

Nach dem Anlegen weiß die Kontaktperson genau, was zu tun ist, und hat alle Materialien, um die Aktion bekannt zu machen.

## Anforderungen

1. Start-Assistent im Dashboard, solange die Aktion jung ist oder die Checkliste unvollständig: Schritte mit Haken (Team informieren, Mitmachen-Link teilen, erste Bestellung, Sammel-Link in der Elterngruppe, Lieferadresse eintragen). Fortschritt wird gespeichert.
2. Textvorlagen zum Kopieren und Teilen (WhatsApp, E-Mail, Elternbrief), mit eingesetztem Gruppennamen, Projekt, Ziel, Bestellschluss und Link. Teilen-Buttons wie in `SammelLinkBox.tsx`.
3. Elternbrief als druckbares A4-Dokument.
4. Flyer (A5) und Plakat (A4/A3) mit QR-Code zum Sammel-Link, Zielbalken-Grafik, Bestellschluss. QR-Code serverseitig oder im Browser erzeugen (kleine Bibliothek ohne externe Dienste).
5. Papier-Bestellzettel für die Haustür (A4): alle Produkte im Katalog mit Preis und Grundpreis, Spalten für Name und Mengen, Hinweis auf Barzahlung bei Übergabe. Spalten passend zur Haustür-Erfassung im Dashboard, damit das Übertragen schnell geht.
6. Alle Druckvorlagen über Druck-CSS oder PDF; Farben und Schrift aus dem Designsystem.

## Abnahme

- QR-Code führt auf den Sammel-Link der Aktion.
- Bestellzettel enthält automatisch jedes Produkt mit `imKatalog: true`.
- Vorlagen sehen gedruckt in Schwarz-Weiß sauber aus.
