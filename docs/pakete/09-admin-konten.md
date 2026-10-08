# Paket 09 · Persönliche Admin-Konten und Änderungsprotokoll

Phase 2 · deckt AD-01 ab · setzt Paket 01 und 02 voraus

## Ziel

Jedes Teammitglied meldet sich mit eigenem Konto an. Jede wichtige Änderung im internen Bereich ist einer Person zugeordnet.

## Anforderungen

1. Tabelle `admin_nutzer`: Name, E-Mail, Rolle (`admin`, `team`, `nur_lesen`), aktiv, erstellt.
2. Anmeldung per E-Mail-Link (Magic Link, 15 Minuten gültig, einmal verwendbar) statt gemeinsamem Passwort. Keine Passwörter speichern.
3. Sitzungen serverseitig in einer Tabelle `admin_sitzungen` (Ablauf 8 Stunden, widerrufbar). Abmelden löscht die Sitzung; ein Admin kann alle Sitzungen einer Person beenden.
4. Ersteinrichtung: Gibt es noch keinen Nutzer, legt `ADMIN_ERSTE_EMAIL` (Umgebungsvariable) beim ersten Start einen Admin an. Das alte `ADMIN_PASSWORT` entfällt; Übergang im README beschreiben.
5. Rollen: `nur_lesen` sieht alles, ändert nichts; `team` bearbeitet Aktionen, Zahlungen, Notizen; `admin` zusätzlich Nutzerverwaltung, Kampagnen und Löschfunktionen.
6. Tabelle `protokoll`: Zeitpunkt, Nutzer, Aktion (z. B. `status_geaendert`, `zahlung_vermerkt`, `rechnung_erstellt`), betroffene Aktion bzw. Datensatz, Details als JSON. Alle schreibenden Admin-APIs schreiben einen Eintrag.
7. Seite „Team“ im Admin: Nutzer anlegen, Rolle ändern, deaktivieren. Seite „Protokoll“ mit Filter nach Aktion und Nutzer.
8. Middleware und `istAdmin` auf die neuen Sitzungen umstellen; Rolle in API-Routen prüfen.

## Abnahme

- Test: deaktivierter Nutzer kann sich nicht anmelden, laufende Sitzung endet.
- Test: `nur_lesen` erhält bei schreibenden APIs 403.
- Jede Statusänderung erscheint im Protokoll mit Namen.
