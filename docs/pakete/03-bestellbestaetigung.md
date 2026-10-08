# Paket 03 · Bestellbestätigung per E-Mail

Phase 1 · deckt BE-01 ab · setzt Paket 01 und 02 voraus

## Ziel

Bestellungen über den Sammel-Link zählen erst, wenn die bestellende Person ihre E-Mail-Adresse bestätigt hat. Damit verschwinden Fake- und Tippfehler-Bestellungen aus Zielbalken, Packliste und Rechnung.

## Anforderungen

1. Neue Spalten in `bestellungen`: `status` (`unbestaetigt`, `bestaetigt`, `storniert`), `bestaetigt_am`, `zugriffs_token` (zufällig, mindestens 18 Byte, eindeutig). Migration: alle bestehenden Bestellungen gelten als `bestaetigt`.
2. Sammel-Link-Bestellung (`/api/s/[code]/bestellungen`): speichert als `unbestaetigt` und sendet eine Mail an die bestellende Person mit Aufstellung (Produkte, Mengen, Summe), Hinweis „bezahlt wird bei Übergabe an die Gruppe“ und Bestätigungslink.
3. Bestätigungsseite `/bestellung/[token]`: Klick setzt `bestaetigt`; erst dann geht die Bestellmail ans Team (`bestellMail`). Die Seite zeigt die Bestellung und den Status.
4. Unbestätigte Bestellungen verfallen nach 48 Stunden bzw. spätestens mit Bestellschluss (bei Abruf herausfiltern, zusätzlich Aufräumen per Admin-Aktion oder geplanter Route).
5. Haustür-Bestellungen aus dem Dashboard sind sofort `bestaetigt` (die Kontaktperson hat sie erfasst); E-Mail dort weiter optional.
6. **Alle** Berechnungen, Zielbalken, Rangliste, Packliste, CSV-Export und öffentliche Kennzahlen zählen nur `bestaetigt`. Zentral in `repo.ts`/`berechnungen.ts` filtern, nicht an jeder Stelle einzeln.
7. Sammel-Link-Seite: nach dem Absenden klarer Hinweis „Bitte bestätige deine Bestellung über den Link in deiner E-Mail“.

## Nicht im Umfang

- Ändern und Stornieren durch Bestellende (Paket 04, nutzt aber denselben `zugriffs_token`).

## Abnahme

- Test: unbestätigte Bestellung erscheint in keiner Kennzahl; nach Bestätigung schon.
- Test: abgelaufene unbestätigte Bestellung bleibt unberücksichtigt.
- Mail an Bestellende im `postausgang/` lokal prüfbar.
