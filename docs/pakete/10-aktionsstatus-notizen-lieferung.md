# Paket 10 · Aktionsstatus, Notizen, Liefertermin

Phase 2 · deckt AD-02, AD-03, AD-06, DA-06 ab · setzt Paket 09 voraus

## Ziel

Das Team sieht jederzeit, in welcher Phase jede Aktion steht, hält Absprachen mit der Kontaktperson fest und informiert sie über die Lieferung.

## Anforderungen

1. Status erweitern (`AktionStatus`, Migration für Bestand): `vorbereitung`, `laufend`, `bestellschluss`, `eingekauft`, `geliefert`, `bezahlt`, `abgeschlossen`, `storniert`, `pausiert`. Bestellschluss wird automatisch erreicht (Datum), alle späteren Status setzt das Team. Erlaubte Übergänge zentral definieren und testen.
2. Admin-Übersicht als Pipeline: Spalten oder Filter je Status mit Anzahl, je Aktion Gruppe, Kontaktperson, Bestellschluss, Artikel, offener Betrag, Ansprechpartner im Team.
3. Ansprechpartner: jede Aktion bekommt ein Teammitglied (aus Paket 09) zugewiesen, sichtbar für die Kontaktperson im Dashboard (Name, Telefon, E-Mail aus dem Nutzerprofil).
4. Notizen je Aktion: Freitext mit Typ (Anruf, Mail, Absprache, Sonstiges), Zeitpunkt, Autor. Nur intern sichtbar.
5. Bestellschluss verlängern (einmalig bis 7 Tage, solange Status `laufend` oder `bestellschluss` und noch nicht eingekauft), Aktion pausieren und stornieren. Mail an die Kontaktperson bei jeder dieser Änderungen.
6. Lieferung: Team setzt Liefertermin und Status (`eingekauft`, `geliefert`). Dashboard der Kontaktperson zeigt Liefertermin und Status prominent; Mail an die Kontaktperson bei Änderung.
7. Alle Änderungen im Protokoll (Paket 09).

## Abnahme

- Test: unzulässiger Statusübergang (z. B. `vorbereitung` → `bezahlt`) wird abgelehnt.
- Test: nach Verlängerung nimmt der Sammel-Link wieder Bestellungen an.
- Kontaktperson sieht Liefertermin und Ansprechpartner im Dashboard.
