# Paket 12 · Rechnung, Abrechnungsübersicht und Zahlungseingang

Phase 2 · deckt AD-10, AD-05, DA-05 ab · setzt Paket 03, 07, 09 und 10 voraus

## Ziel

Der interne Bereich berechnet je Aktion die Rechnung an die Gruppe und erzeugt sie als PDF. Die Kontaktperson sieht im Dashboard denselben Betrag. Das Team vermerkt den Zahlungseingang. Bezahlt wird außerhalb der Website.

## Berechnung (eine Funktion für alles)

Neue Funktion in `src/lib/berechnungen.ts`, z. B. `rechnungFuerAktion(aktion, bestellungen, kampagnen)`, die überall genutzt wird (Rechnung, Dashboard, Admin-Kennzahlen):

1. Basis: alle bestätigten, nicht stornierten Bestellungen der Aktion.
2. Je Produkt: Menge, Verkaufspreis brutto, Gruppenanteil je Stück, Rechnungspreis je Stück = Verkaufspreis − Gruppenanteil (brutto).
3. Summen getrennt nach Mehrwertsteuersatz (7 % und 19 %, aus Paket 07): Brutto, Netto, Steuerbetrag. Rundung je Steuersatz auf Cent, nicht je Position.
4. Kampagnenweg: Geld-Boni der Aktion (`wegStand(...).bonusKasse` und `bonusTop`) als eigene Gutschriftzeile abziehen. Sachleistungen erscheinen nicht auf der Rechnung, aber in den Kennzahlen (Paket 15).
5. Ergebnis: Positionen, Zwischensummen je Steuersatz, Gutschriften, Rechnungsbetrag, außerdem zur Information Gesamtumsatz der Gruppe und Gruppenanteil.

## Rechnung als Dokument

1. Tabelle `rechnungen`: fortlaufende Nummer (Format konfigurierbar, z. B. `SW-2026-0001`, lückenlos per Datenbank-Sequenz), Aktion, Datum, Leistungsdatum (= Liefertermin), Empfänger, eingefrorene Positionen und Summen als JSON, Status (`entwurf`, `gestellt`, `storniert`).
2. Erstellen erst ab Status `geliefert`. Eine gestellte Rechnung wird nie geändert; Korrektur = Stornorechnung plus neue Rechnung.
3. Rechnungsempfänger als Felder an der Aktion: Name der Gruppe bzw. des Vereins, Ansprechperson, Anschrift. Im Admin pflegbar, beim Anlegen optional abgefragt.
4. Absenderdaten, Steuernummer bzw. USt-IdNr., Bankverbindung, Zahlungsziel (Standard 14 Tage) und ein optionaler Hinweis zur Kleinunternehmerregelung als Konfiguration in `src/lib/brand.ts` bzw. Umgebungsvariablen. Ist die Kleinunternehmerregelung aktiv, keine Steuer ausweisen und den Pflichthinweis drucken.
5. PDF-Erzeugung serverseitig (z. B. mit `@react-pdf/renderer` oder einer druckbaren HTML-Seite plus Druck-CSS; Entscheidung kurz begründen). Download im Admin, Versand per Mail an die Kontaktperson auf Knopfdruck.

## Abrechnungsübersicht im Dashboard der Kontaktperson

1. Abschnitt „Abrechnung“: Gesamtumsatz der Gruppe, eurer Anteil, Boni aus dem Kampagnenweg, Betrag an Sparschwabe, Zahlungsziel, Bankverbindung und Verwendungszweck (Rechnungsnummer bzw. Aktionscode).
2. Vor der Rechnung als „vorläufig“ gekennzeichnet, danach mit Rechnungsnummer und PDF-Download.
3. Status „bezahlt“, sobald das Team den Eingang vermerkt hat.

## Zahlungseingang im Admin

1. Zahlung vermerken: Betrag, Datum, Art (bar, Überweisung), Notiz. Mehrere Teilzahlungen möglich.
2. Offener Betrag je Aktion und Übersicht „offene Beträge“ mit Fälligkeit; überfällige hervorheben.
3. Ist der Rechnungsbetrag gedeckt, Status der Aktion auf `bezahlt` (Vorschlag, Bestätigung durch das Team).
4. Alles im Protokoll (Paket 09).

## Nicht im Umfang

- Online-Zahlung, Zahlungsdienstleister, Bankabgleich, DATEV-Export.

## Abnahme

- Tests für `rechnungFuerAktion`: gemischte Steuersätze, Rundung, Boni, Aktion ohne Bestellungen, Produkt mit `imKatalog: false`.
- Test: Betrag im Dashboard = Betrag auf der Rechnung = offener Betrag im Admin vor Zahlung.
- Test: Rechnungsnummern sind lückenlos und eindeutig, auch bei gleichzeitiger Erstellung.
- Das PDF enthält alle Angaben aus Punkt 1–4 von „Rechnung als Dokument“.
