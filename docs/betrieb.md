# Betrieb: Überwachung, Backups, Testumgebung, Mail

Stand: Paket 16. Diese Datei ist das Betriebshandbuch: was läuft, wie man merkt, dass etwas nicht läuft, und wie man
Daten zurückholt. Ganz unten steht die Checkliste für den Livegang.

## 1. Umgebungen

| `UMGEBUNG` | Zweck | Besonderheiten |
|---|---|---|
| `lokal` (Standard) | Entwicklung | PGlite in `.daten/`, Mails ohne SMTP in `postausgang/` |
| `staging` | Testumgebung vor jedem Livegang | gelbes Band „TESTUMGEBUNG“ oben auf jeder Seite; nie indexierbar (`robots.txt` sperrt alles, `noindex` in Metadaten und Kopfzeile `X-Robots-Tag`, auch wenn `NEXT_PUBLIC_INDEXIERUNG=true`); **alle Mails gehen an `STAGING_MAIL_AN`** mit `[Staging]` im Betreff (ohne die Variable verschickt Staging mit SMTP gar nichts) |
| `produktion` | echter Betrieb | – |

Staging bekommt eine **eigene Datenbank** (nie die Produktionsdatenbank) und ein eigenes `CRON_SECRET`. Wie Staging
eingerichtet wird, steht im README unter „Staging (Testumgebung)“.

**Produktion und Staging laufen auf einem Raspberry Pi**, als zwei Installationen mit eigener Datenbank, eigenem
Dienst und eigener `.env.production` (`/opt/sparschwabe-staging`, Port 3000, Tailscale Funnel;
`/opt/sparschwabe-produktion`, Port 3001, Cloudflare Tunnel). Staging rollt jeden grünen Push auf `main` automatisch aus
(„Deploy Staging“), Produktion nur einen Release-Tag `v*` („Deploy Produktion“). Beide über `scripts/deploy-pi.sh`:
Build in den gerade nicht laufenden Ordner, Neustart, Health-Check mit Commit, bei Fehlschlag zurück auf den alten Stand.
Läuft ein Deployment rot, schickt GitHub eine Mail. Einrichtung, Release und Rollback: README unter
„Raspberry Pi: Produktion und Staging“.

Unter `/admin/betrieb` zeigt der interne Bereich Umgebung, Version, Datenbank, Fehlerdienst und **Konfigurationshinweise**
(was für diese Umgebung fehlt oder falsch aussieht).

## 2. Überwachung

### Health-Check

`GET /api/health` (auch `HEAD`) prüft die Datenbank mit `select 1` (Zeitlimit 5 Sekunden; der erste Aufruf nach einer Ruhepause von Neon kann länger dauern – im Monitoring 2 Fehlversuche bis zum Alarm zulassen):

```json
{ "status": "ok", "version": "0.1.0", "commit": "a1b2c3d4e5f6", "umgebung": "produktion", "datenbank": "ok", "dauerMs": 4, "zeit": "…" }
```

Ist die Datenbank nicht erreichbar: **HTTP 503** mit `"status": "fehler"`. Die Antwort enthält keine Verbindungsdaten.

Einen externen Verfügbarkeitsdienst alle 1–5 Minuten auf `https://www.eure-domain.de/api/health` zeigen lassen,
Alarm bei Status ≠ 200 per Mail oder Push an mindestens zwei Personen. Möglich z. B. Uptime Kuma (selbst gehostet, etwa auf
dem Hetzner-Server – dann aber nicht auf demselben Server wie die App) oder ein Monitoring-Dienst mit Sitz in der EU.
Der Check sendet keine personenbezogenen Daten; ein AVV ist dafür in der Regel nicht nötig.

### Fehlerberichte

- Serverfehler aus `sicher()` (alle API-Routen), Fehler beim Rendern von Seiten (`src/instrumentation.ts`,
  `onRequestError`), fehlgeschlagene Mails und Fehler im Browser (`src/components/FehlerMelder.tsx` → `POST /api/fehler`
  → Server) gehen an einen **Sentry-kompatiblen Dienst** (`src/server/fehlerbericht.ts`, ohne SDK, ein HTTP-POST je Fehler).
- **EU-Hosting:** Sentry mit Datenregion EU (DSN-Host endet auf `.ingest.de.sentry.io`) oder GlitchTip selbst gehostet.
  Die Seite „Betrieb“ warnt, wenn der DSN auf einen Sentry-Host außerhalb der EU zeigt. AVV mit dem Anbieter abschließen.
- Einschalten: `FEHLER_DSN` setzen. Abschalten: `FEHLER_DSN` leeren oder `FEHLERBERICHTE=aus`. Der Browser-Melder wird nur
  eingebunden, wenn Fehlerberichte beim Build aktiv sind (nach Änderung neu deployen).
- **Gesendet wird nur:** Fehlertyp, Meldung, Stack (Dateien, Funktionen, Zeilen), Umgebung, Version, Quelle
  (`server`, `render`, `client`, `mail`), Routen-Muster (z. B. `/bestellung/[token]`) und Anfrage-ID.
  **Nie:** Anfragedaten, Formularinhalte, Kopfzeilen, Cookies, IP-Adressen, Nutzer.
- Meldung und Stack laufen durch `bereinigen()` (`src/lib/bereinigen.ts`): E-Mail-Adressen, Telefonnummern, IBAN,
  zufällige Schlüssel, Abfrageteile von Adressen (`?k=…`, `?t=…`) und Werte aus Datenbankfehlern (`params: …`,
  `Failing row contains …`, `Key (…)=(…)`) werden ersetzt. Namen lassen sich nicht zuverlässig erkennen – deshalb gehören
  Namen nie in Fehlermeldungen im Code (`Ablehnung`-Texte gehen ohnehin nicht an den Fehlerdienst).
- Die 500-Antwort an Nutzer nennt eine **Fehlernummer** (= Anfrage-ID). Im Fehlerdienst danach im Tag `anfrage_id` suchen.

**Prüfen (Abnahme):** Unter `/admin/betrieb` als Admin „Testfehler auslösen“. Der Fehler enthält absichtlich eine erfundene
E-Mail-Adresse, Telefonnummer, IBAN und einen Schlüssel. Im Fehlerdienst muss er erscheinen – mit `[E-Mail]`, `[Nummer]`,
`[IBAN]`, `[Schlüssel]`, `?[entfernt]` statt der Werte. Automatisch geprüft in `tests/server/betrieb.test.ts`.

### Logs

Alle Server-Logs sind JSON, eine Zeile je Ereignis (`src/server/log.ts`):

```json
{"zeit":"2026-10-11T08:00:00.000Z","stufe":"fehler","ereignis":"api_fehler","anfrageId":"f3a9…","umgebung":"produktion","version":"0.1.0+a1b2c3d4e5f6","fehler":{"typ":"Error","meldung":"…"}}
```

- Anfrage-ID: von Vercel (`x-vercel-id`) bzw. dem Proxy (`x-request-id`) übernommen, sonst neu; steht auch in der
  Antwort-Kopfzeile `X-Anfrage-Id`.
- Ereignisse u. a.: `api_fehler`, `anfrage_fehler`, `client_fehler`, `mail_fehlgeschlagen`, `mail_postausgang`,
  `cron_loeschen`, `cron_erinnerungen`, `health_datenbank`.
- **Keine personenbezogenen Daten in Logs:** nur Codes, IDs, Anzahlen und bereinigte Fehlertexte. Neue Log-Aufrufe nur
  über `log()` und Fehler nur über `fehlerInfo()`.
- Vercel: Logs unter „Logs“ (Aufbewahrung je nach Tarif kurz). Coolify: Container-Logs; Docker-Logrotation einstellen
  (z. B. `max-size: 20m`, `max-file: 5`).

### Mail-Protokoll

Jede Mail landet in der Tabelle `mail_log`: Zeitpunkt, Art (z. B. `bestellung_bestaetigen`), Empfänger-Typ (Team,
Kontaktperson, Bestellende, Teammitglied), Betreff, Status (`versendet`, `postausgang`, `fehler`, `unterdrueckt`),
„an Testadresse umgeleitet“, Fehlercode (z. B. `EAUTH`, `ECONNECTION`) und Aktionscode. **Keine Empfängeradresse, kein
Inhalt**; bei Kontaktanfragen steht nur „Kontaktanfrage“ als Betreff (der echte enthält den Namen). Einträge werden nach
`LOESCHFRIST_TAGE` vom täglichen Lösch-Cron gelöscht.

Sichtbar unter `/admin/betrieb` (Filter „Nur fehlgeschlagene“, Zählung der letzten 7 Tage). Täglich kurz draufschauen;
bei Fehlern: SMTP-Zugang, Kontingent des Mail-Dienstes, DNS-Einträge prüfen. Eine fehlgeschlagene Bestätigungsmail
bedeutet: Die bestellende Person kann nicht bestätigen – Kontaktperson informieren, sie kann im Dashboard manuell bestätigen.

## 3. Mail-Zustellbarkeit

- **Mail-Dienst mit Rechenzentrum in der EU** und AVV, Versand per SMTP (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`,
  `SMTP_PASS`). Beispiele: Brevo, Mailjet, Scaleway Transactional Email, oder das SMTP des Mail-Hosters der Domain
  (z. B. bei kleinem Volumen). Vor Vertragsschluss Serverstandort und AVV prüfen.
- **Absenderdomain** = eigene Domain: `MAIL_ABSENDER="Sparschwabe <noreply@eure-domain.de>"`. Am besten eine Subdomain nur
  für Systemmails (z. B. `mail.eure-domain.de`), dann beeinflussen Probleme dort nicht die Postfächer des Teams.
- **DNS-Einträge** (Werte gibt der Mail-Dienst vor):

| Eintrag | Name | Beispielwert | Zweck |
|---|---|---|---|
| SPF (TXT) | `eure-domain.de` | `v=spf1 include:<spf-des-dienstes> ~all` | erlaubt dem Dienst, für die Domain zu senden. Nur **ein** SPF-Eintrag je Name; mehrere Dienste per `include:` zusammenfassen |
| DKIM (TXT oder CNAME) | `<selektor>._domainkey.eure-domain.de` | vom Dienst | Signatur jeder Mail |
| DMARC (TXT) | `_dmarc.eure-domain.de` | `v=DMARC1; p=none; rua=mailto:dmarc@eure-domain.de` | Richtlinie und Berichte |
| Return-Path / Bounce (CNAME) | vom Dienst | vom Dienst | SPF-Ausrichtung (falls angeboten) |

- **DMARC stufenweise:** zuerst `p=none` und die Berichte (`rua`) 2–4 Wochen beobachten, dann `p=quarantine`, später
  `p=reject`. Für die Berichte eine eigene Adresse oder einen Auswertedienst in der EU nutzen.
- **Prüfen:** `/admin/betrieb` → „Testmail an mich“ → im Mailprogramm „Original anzeigen“: `spf=pass`, `dkim=pass`,
  `dmarc=pass`. Zusätzlich an ein Gmail- und ein GMX/Web.de-Postfach senden und prüfen, dass nichts im Spam landet.
- Antworten: Mails an Kontaktpersonen haben `Reply-To` auf das Team bzw. die Ansprechperson – das Postfach
  `BESTELL_MAIL_AN` muss gelesen werden.

## 4. Backups

Backups enthalten alle personenbezogenen Daten. Speicherorte nur in der EU, Zugriff nur für wenige Personen.
Aufbewahrung **30 Tage**; danach sind auch die durch das Löschkonzept anonymisierten Daten aus allen Backups verschwunden
(in der Datenschutzerklärung erwähnen).

### Variante Pi (derzeit): Raspberry Pi + Hetzner Storage Box

1. `scripts/pi/backup-produktion.sh` läuft täglich um 02:30 (crontab aus `scripts/pi/einrichten.sh`), ruft
   `scripts/backup.sh` mit den Werten aus `/opt/sparschwabe-produktion/.env.production` auf und meldet sich bei
   `HEARTBEAT_BACKUP` (bei Fehlern mit `/fail`). Lokal liegen die Dumps in `/var/backups/sparschwabe` (30 Tage).
2. **Außer Haus nur verschlüsselt:** Mit `BACKUP_AGE_EMPFAENGER=age1…` (öffentlicher Schlüssel) verschlüsselt das Skript
   jeden Dump mit [age](https://age-encryption.org) nach `aussen/` und spiegelt diesen Ordner nach `BACKUP_KOPIE_ZIEL`
   (`rsync --delete` nur für `sparschwabe-*.dump.age*`) – am Ziel gelten damit dieselben 30 Tage. Der **private Schlüssel
   liegt nicht auf dem Pi**, sondern im Passwort-Manager (und ausgedruckt an einem sicheren Ort): Ohne ihn lässt sich
   keine Kopie wiederherstellen. Schlüsselpaar einmalig erzeugen: `age-keygen -o schluessel.txt` (Ausgabe „Public key“ =
   `BACKUP_AGE_EMPFAENGER`), `schluessel.txt` danach vom Pi entfernen.
3. **Hetzner Storage Box** (Standort Deutschland, AVV in der Hetzner-Konsole): SSH-Schlüssel des App-Nutzers dort
   hinterlegen, in `~/.ssh/config` einen Host `storagebox` mit `HostName u123456.your-storagebox.de`, `User u123456`,
   `Port 23` (rsync läuft nur über Port 23) anlegen, `BACKUP_KOPIE_ZIEL=storagebox:sparschwabe/`. In der Konsole
   **automatische Snapshots** einschalten (z. B. täglich, 14 Tage): Sie schützen davor, dass ein versehentlich geleerter
   lokaler Ordner per Spiegelung auch die Kopien löscht.
4. Was nicht drin ist: Code und Konfiguration (liegt in GitHub bzw. gehört in den Passwort-Manager – die beiden
   `.env.production` dort ablegen) und die Staging-Datenbank (Testdaten).

### Variante A: Vercel + Neon

1. **Neon Point-in-Time-Restore:** Neon hält einen Änderungsverlauf, aus dem sich jeder Zeitpunkt als neuer Branch
   wiederherstellen lässt. Die Dauer hängt vom Tarif ab – im Projekt unter den Einstellungen die
   Aufbewahrung des Verlaufs (History retention) prüfen und, wenn der Tarif es erlaubt, auf 30 Tage stellen.
2. **Zusätzlich täglich `pg_dump`** (unabhängig von Neon, falls das Konto oder Projekt verloren geht): `scripts/backup.sh`
   auf einem Rechner in der EU per Cron ausführen, z. B. einem kleinen Hetzner-Server oder dem Rechner, auf dem das
   Monitoring läuft. **Nicht** als GitHub-Action mit Artefakten (Speicherort USA).

### Variante B: Hetzner + Coolify

1. Coolify kann Postgres-Datenbanken selbst sichern (Scheduled Backups in der Datenbank-Ressource, Ziel z. B. S3-kompatibler
   Speicher von Hetzner). Aufbewahrung 30 Tage einstellen.
2. Oder `scripts/backup.sh` per Cron auf dem Server, Kopie auf eine **Hetzner Storage Box** (`BACKUP_KOPIE_ZIEL`, per
   rsync über SSH-Schlüssel). Auf der Storage Box eine eigene Aufräumregel (z. B. Snapshots/Cron dort) oder einen
   zweiten Aufruf mit `find … -mtime +29 -delete` einrichten.
3. Zusätzlich Server-Snapshots von Hetzner (ersetzen kein Datenbank-Backup, helfen aber beim Neuaufsetzen).

### Skript `scripts/backup.sh`

```bash
# /etc/cron.d/sparschwabe-backup – täglich 02:30 Uhr (vor dem Lösch-Cron um 03:00 UTC)
30 2 * * * backup DATABASE_URL='postgres://…' BACKUP_ORDNER=/var/backups/sparschwabe BACKUP_KOPIE_ZIEL='u123456@u123456.your-storagebox.de:sparschwabe/' /opt/sparschwabe/scripts/backup.sh >> /var/log/sparschwabe-backup.log 2>&1
```

- Erstellt `sparschwabe-JJJJMMTT-hhmmss.dump` (pg_dump Custom-Format) plus `.sha256`, prüft das Inhaltsverzeichnis
  (Tabellen `aktionen`, `bestellungen`, `teilnehmer`, `rechnungen` vorhanden), kopiert optional weg und löscht lokal
  Dumps älter als `BACKUP_TAGE` (Standard 30). Mit `BACKUP_AGE_EMPFAENGER` geht nur die verschlüsselte Fassung weg
  (siehe „Variante Pi“).
- `pg_dump` muss mindestens die Version des Datenbankservers haben (Neon/Coolify-Postgres-Version prüfen,
  z. B. `apt install postgresql-client-16`).
- Der Ordner wird mit `umask 077` angelegt; nur der Backup-Nutzer liest ihn.
- **Überwachen:** Das Skript endet mit Exit-Code ≠ 0 bei Fehlern. Den Cron-Lauf z. B. mit einem „Heartbeat“-Check des
  Monitoring-Dienstes verbinden (`… && curl -fsS <heartbeat-url>`), damit ein ausbleibendes Backup auffällt.

## 5. Wiederherstellung

**Immer zuerst in eine neue, leere Datenbank** wiederherstellen, prüfen, dann umschalten. Nie direkt über die laufende
Produktionsdatenbank.

### Aus `pg_dump` (`scripts/wiederherstellen.sh`)

```bash
# 1. leere Datenbank anlegen (Neon: neuer Branch/neue DB; Coolify: neue Postgres-Ressource oder createdb)
createdb "postgres://…/sparschwabe_wiederhergestellt"
# 2. zurückspielen – prüft die .sha256, bricht ab, wenn das Ziel schon Tabellen hat (ersetzen nur mit --ueberschreiben)
ZIEL_DATABASE_URL='postgres://…/sparschwabe_wiederhergestellt' scripts/wiederherstellen.sh /var/backups/sparschwabe/sparschwabe-20261011-023000.dump
# Verschlüsselte Kopie von der Storage Box: privaten age-Schlüssel nur für die Dauer der Wiederherstellung auf den Rechner
ZIEL_DATABASE_URL='postgres://…' AGE_SCHLUESSEL=/pfad/schluessel.txt scripts/wiederherstellen.sh sparschwabe-20261011-023000.dump.age
```

Auf dem Pi die leere Datenbank als `postgres` anlegen (`sudo -u postgres createdb -O sparschwabe_produktion
sparschwabe_wiederhergestellt`) und zum Prüfen Staging kurz darauf zeigen lassen – Staging verschickt Mails nur an
`STAGING_MAIL_AN`. Danach Staging zurückstellen und die Probe-Datenbank löschen (`dropdb`).

Das Skript gibt am Ende die Zeilenzahl jeder Tabelle aus. Dann:

3. Staging (oder eine Vorschau) mit `DATABASE_URL` auf die wiederhergestellte Datenbank starten. `npm run build` spielt
   fehlende Migrationen ein, falls das Backup älter als der Code ist.
4. Prüfen: `/api/health` = 200, `/admin` zeigt die erwarteten Aktionen, eine Aktion im Dashboard öffnen, Rechnungsnummern
   (`/admin/abrechnung`) und letzter Zahlungseingang plausibel.
5. Umschalten: `DATABASE_URL` in Produktion auf die wiederhergestellte Datenbank setzen und neu deployen. Alles, was nach
   dem Backup-Zeitpunkt passiert ist (Bestellungen, Mails), fehlt – mit dem Mail-Protokoll und den Mails an
   `BESTELL_MAIL_AN` abgleichen und betroffene Gruppen informieren.
6. Nach einer Wiederherstellung sofort den Lösch-Cron einmal laufen lassen (`/admin` → „Löschfrist jetzt anwenden“), damit
   inzwischen fällige Anonymisierungen nicht verloren gehen.

### Aus Neon Point-in-Time

In Neon einen Branch zum gewünschten Zeitpunkt anlegen, dessen Verbindungs-URL wie oben in Schritt 3–5 verwenden.

### Automatisch getestet

`scripts/backup-pruefen.sh` läuft in der CI (Job `backup`) gegen ein echtes Postgres 16: Migrationen einspielen,
Testdaten anlegen, `backup.sh`, `wiederherstellen.sh` in eine leere Datenbank, Zeilenzahlen aller Tabellen und Zahl der
Migrationen vergleichen, und prüfen, dass eine zweite Wiederherstellung in die gefüllte Datenbank ohne
`--ueberschreiben` abbricht. Ebenso für die verschlüsselte Kopie: Am Kopie-Ziel liegt nur `*.dump.age`, zu alte Kopien
verschwinden dort, fremde Dateien bleiben, und die Wiederherstellung mit dem age-Schlüssel ergibt dieselben Zeilen.

### Probe auf Staging (vor dem Livegang, danach alle 6 Monate)

Einmal den ganzen Ablauf mit einem echten Backup durchspielen und hier eintragen:

| Datum | Wer | Backup (Datei/Zeitpunkt) | Ziel | Dauer | Ergebnis / Auffälligkeiten |
|---|---|---|---|---|---|
| _offen_ | | | Staging | | |

## 6. Crons

| Route | Zeit (UTC) | Zweck |
|---|---|---|
| `/api/cron/loeschen` | 03:00 | Löschfrist (Paket 08), verfallene Bestellungen, altes Mail-Protokoll |
| `/api/cron/erinnerungen` | 07:00 | Erinnerung Lieferadresse (Paket 11) |
| `scripts/backup.sh` | 02:30 | Backup (nur Variante mit eigenem Server/Cron) |

Raspberry Pi: crontab des App-Nutzers aus `scripts/pi/einrichten.sh` – `scripts/pi/cron.sh <instanz> <route>` für
beide Instanzen (Produktion fünf Minuten nach Staging), `scripts/pi/backup-produktion.sh` um 02:30; Zeiten in der
Zeitzone des Pi. Ausgabe: `journalctl -t sparschwabe-cron`. Mit `HEARTBEAT_CRON_LOESCHEN`, `HEARTBEAT_CRON_ERINNERUNGEN`
und `HEARTBEAT_BACKUP` in der `.env.production` der Produktion meldet jeder Lauf Erfolg oder Fehler an einen
Heartbeat-Dienst (z. B. healthchecks.io), der Alarm schlägt, wenn ein Lauf fehlschlägt oder ausbleibt.

Vercel: `vercel.json`. Coolify: Scheduled Tasks mit
`curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://www.eure-domain.de/api/cron/loeschen` (bzw. `…/erinnerungen`).
Ergebnis steht im Log (`cron_loeschen`, `cron_erinnerungen`) und beim Lösch-Cron im Protokoll als „System“.

## 7. Checkliste für den Livegang

**Umgebungsvariablen (Produktion)**

- [ ] `UMGEBUNG=produktion`, `STAGING_MAIL_AN` nicht gesetzt
- [ ] `DATABASE_URL` (Region Frankfurt), `DB_POOL_MAX` passend zum Tarif
- [ ] `NEXT_PUBLIC_SITE_URL=https://www.eure-domain.de` (ohne Schrägstrich am Ende)
- [ ] `NEXT_PUBLIC_PROTOTYP=false`, `DEMO_DATEN=false`, `NEXT_PUBLIC_INDEXIERUNG=true` (erst wenn Rechtstexte final sind)
- [ ] `ADMIN_ERSTE_EMAIL`, danach weitere Konten unter `/admin/team`
- [ ] `CRON_SECRET` (zufällig, ≥ 32 Zeichen, anders als auf Staging)
- [ ] `LOESCHFRIST_TAGE` wie in der Datenschutzerklärung
- [ ] `RECHNUNG_*` vollständig (keine Warnung auf der Seite einer Aktion)
- [ ] `FEHLER_DSN` (EU), `FEHLERBERICHTE=an`
- [ ] `/admin/betrieb`: keine Konfigurationshinweise mehr
- [ ] `npm run pruefe:betrieb` grün (läuft in der CI)
- [ ] `npm run pruefe:livegang -- /opt/sparschwabe-produktion/.env.production` meldet „Nichts mehr offen“

**Domain**

- [ ] Domain mit Vercel bzw. Coolify verbunden, HTTPS aktiv, `www` und ohne `www` leiten auf eine Adresse um
- [ ] `NEXT_PUBLIC_SITE_URL` angepasst und neu deployt; Links in einer Testmail zeigen auf die Domain
- [ ] `robots.txt` und `sitemap.xml` erreichbar, Sitemap in der Google Search Console eingereicht

**Mail**

- [ ] Mail-Dienst in der EU, AVV abgeschlossen
- [ ] `SMTP_*`, `MAIL_ABSENDER` (eigene Domain), `BESTELL_MAIL_AN` (Postfach wird gelesen)
- [ ] SPF, DKIM, DMARC (`p=none`) gesetzt; Testmail zeigt dreimal `pass`; nicht im Spam bei Gmail und GMX/Web.de
- [ ] Erinnerung im Kalender: DMARC nach 2–4 Wochen auf `p=quarantine`

**Backups**

- [ ] Neon-Verlauf bzw. Coolify-Backups auf 30 Tage (Pi: entfällt)
- [ ] `scripts/backup.sh` läuft täglich, Kopie an zweitem Ort in der EU, Heartbeat-Überwachung (Pi: verschlüsselt auf
      der Storage Box, dort automatische Snapshots an)
- [ ] Wiederherstellung einmal auf Staging durchgespielt und oben eingetragen

**Monitoring**

- [ ] Verfügbarkeitsdienst prüft `/api/health` alle 1–5 Minuten, Alarm an zwei Personen
- [ ] „Testfehler auslösen“ erscheint im Fehlerdienst, ohne personenbezogene Daten; Alarm-Regel für neue Fehler aktiv
- [ ] Wer schaut wann ins Mail-Protokoll (`/admin/betrieb`) und auf die Fehler? Zuständigkeit festlegen

**Cron für das Löschkonzept (Paket 08)**

- [ ] `/api/cron/loeschen` und `/api/cron/erinnerungen` laufen täglich (Vercel: `vercel.json` aktiv; Coolify: Scheduled Tasks)
- [ ] Am Tag nach dem Livegang im Protokoll (`/admin/protokoll`) einen Eintrag „Löschfrist angewendet“ von „System“ sehen

**Raspberry Pi**

- [ ] System und Datenbank auf SSD (nicht SD-Karte), Boot-Reihenfolge SSD zuerst
- [ ] `sparschwabe-produktion`, `sparschwabe-staging`, `cloudflared`, `postgresql` und der GitHub-Runner laufen nach
      `sudo reboot` von selbst wieder; der Uptime-Alarm kommt beim Neustart und wird wieder grün
- [ ] Erstes Release per Tag ausgerollt, Rollback per „Run workflow“ einmal ausprobiert
- [ ] `IP_KOPFZEILE=cf-connecting-ip` erst, wenn die App nur noch über den Tunnel erreichbar ist
- [ ] Sicherheitsupdates automatisch (`unattended-upgrades`), SSH nur mit Schlüssel
- [ ] Beide `.env.production` und der private age-Schlüssel im Passwort-Manager

**Recht und Verträge (nicht im Code)**

- [ ] AVV mit Hoster, Datenbank, Mail-Dienst, Fehlerdienst, ggf. Monitoring (auf dem Pi: Cloudflare, Hetzner Storage Box)
- [ ] Datenschutzerklärung nennt Fehlerdienst, Mail-Dienst, Hoster, Backup-Aufbewahrung (30 Tage) und Mail-Protokoll
      (auf dem Pi: Cloudflare als Auftragsverarbeiter mit Drittland USA, Backups bei Hetzner)
- [ ] Rechtstexte final (keine `[Platzhalter: …]` mehr)
