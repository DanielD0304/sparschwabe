# Paket 02 · Abhängigkeiten, Datenbankregeln, Spam-Schutz

Phase 1 · deckt TE-02, TE-03, BE-06 ab · setzt Paket 01 voraus

## Ziel

Bekannte Sicherheitslücken schließen, Datenintegrität in der Datenbank absichern und den Schutz gegen massenhafte Anfragen auch bei mehreren Server-Instanzen wirksam machen.

## Anforderungen

1. `npm audit --omit=dev` meldet derzeit 5 Schwachstellen (4 hoch, u. a. `next`, `nodemailer`). Auf gepatchte Versionen aktualisieren, Breaking Changes beheben. Ziel: keine hohen Befunde.
2. Datenbankregeln per Migration:
   - Teilnehmername eindeutig je Aktion, ohne Groß-/Kleinschreibung (z. B. eindeutiger Index auf `aktion_code, lower(name)`); `teilnehmerEintragen` behandelt den Konflikt und gibt den bestehenden Eintrag zurück.
   - Höchstzahl Teilnehmende atomar prüfen (Transaktion oder Zählung im Insert).
   - Zusammenhängende Schreibvorgänge in Transaktionen.
3. Rate-Limits (`src/lib/rateLimit.ts`) in einen gemeinsamen Speicher verlegen, der mit mehreren Instanzen funktioniert. Ohne zusätzlichen Dienst: eine Tabelle `rate_limits` in Postgres mit Schlüssel, Zähler und Ablaufzeit. Lokal weiter funktionsfähig.
4. Client-IP robust ermitteln: hinter Vercel `x-forwarded-for` bzw. die vom Hoster gesetzte Kopfzeile verwenden; Verhalten im README dokumentieren.
5. Bot-Schutz für die öffentlichen Formulare (Sammel-Link-Bestellung, Mitmachen, Kontakt, Aktion anlegen) ohne Tracking durch Dritte: unsichtbares Honeypot-Feld plus Mindest-Ausfüllzeit.

## Nicht im Umfang

- CAPTCHA-Dienste von Drittanbietern.

## Abnahme

- `npm audit --omit=dev` ohne hohe Befunde.
- Test: zwei gleichzeitige Anmeldungen mit gleichem Namen erzeugen nur einen Teilnehmer.
- Test: Rate-Limit greift über zwei getrennte Prozess-Instanzen hinweg (gleiche Datenbank).
- Honeypot-Treffer werden still abgelehnt (Antwort wirkt erfolgreich, nichts wird gespeichert).
