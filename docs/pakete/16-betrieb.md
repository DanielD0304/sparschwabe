# Paket 16 · Betrieb: Überwachung, Backups, Testumgebung, Mail

Phase 2 · deckt TE-04 bis TE-07 ab · setzt Paket 01 voraus

## Ziel

Die Website läuft verlässlich, Fehler fallen auf, bevor Gruppen sie melden, und Daten lassen sich jederzeit wiederherstellen.

## Anforderungen

1. Health-Check-Route (`/api/health`) prüft Datenbankverbindung und gibt Version und Status zurück; für einen externen Verfügbarkeitsdienst.
2. Fehlerberichte: serverseitige Fehler aus `sicher()` und Client-Fehler an einen Dienst mit EU-Hosting senden (z. B. Sentry EU oder selbst gehostet), abschaltbar per Umgebungsvariable; keine Bestellerdaten in Berichten.
3. Strukturiertes Logging (JSON) mit Anfrage-ID; keine personenbezogenen Daten in Logs.
4. Backups: Anleitung und Skript für tägliche Datenbank-Backups (Neon Point-in-Time bzw. `pg_dump` auf Hetzner), Aufbewahrung 30 Tage, und eine dokumentierte, getestete Wiederherstellung (`docs/betrieb.md`).
5. Testumgebung: Umgebungsvariable `UMGEBUNG` (`lokal`, `staging`, `produktion`); Staging zeigt ein deutliches Band, sendet Mails nur an eine Testadresse und ist nicht indexierbar. Deploy-Anleitung für Staging im README.
6. Mail-Zustellbarkeit: Absenderdomain mit SPF, DKIM und DMARC dokumentieren; Mail-Versand über einen Dienst in der EU; fehlgeschlagene Mails im Admin sichtbar (Tabelle `mail_log` mit Empfänger-Typ, Betreff, Status, ohne Inhalt).
7. `docs/betrieb.md`: Checkliste für den Livegang (Umgebungsvariablen, Domain, Mail, Backups, Monitoring, Cron für das Löschkonzept aus Paket 08).

## Abnahme

- `/api/health` liefert bei getrennter Datenbank einen Fehlerstatus.
- Ein absichtlich ausgelöster Fehler erscheint im Fehlerdienst ohne personenbezogene Daten.
- Wiederherstellung aus Backup einmal auf Staging durchgespielt und dokumentiert.
