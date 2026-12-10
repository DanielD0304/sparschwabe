# Sparschwabe – Fundraising-Plattform

Next.js-App mit PostgreSQL-Datenbank. Läuft lokal ohne Installation einer Datenbank und gehostet mit einer echten
Postgres-Datenbank. Solange `NEXT_PUBLIC_PROTOTYP=true` ist, zeigt die Seite Prototyp-Hinweise.

```bash
npm install
cp .env.example .env.local   # nur beim ersten Mal; Werte eintragen (lokal: DEMO_DATEN=true)
npm run dev
```

Dann http://localhost:3000 öffnen. Ohne `DATABASE_URL` speichert die App in einer eingebetteten Datenbank im Ordner
`.daten/` (PGlite). Mails landen ohne SMTP-Daten als `.eml`-Datei in `postausgang/`.

## Ablauf

1. **Aktion anlegen** (`/aktion-starten`) – Gruppe, Ziel, Kontaktperson. Ohne Ankreuzfelder: Ein Hinweis über „Aktion
   anlegen“ sagt, dass das Anlegen „volljährig und Kontaktperson dieser Aktion“ bestätigt, bei Schulklasse und
   Abschlussjahrgang zusätzlich „Die Schulleitung ist informiert und einverstanden“ (beides mit Zeitstempel an der Aktion
   gespeichert; ohne lehnt der Server ab). Danach zeigt das Dashboard den Mitmachen-Link direkt im grünen Hinweis und
   darunter zum Teilen. Die Kontaktperson bekommt per Mail:
   - den **Verwaltungslink** `/aktion/CODE?k=…` (Dashboard, nur für sie – wer ihn hat, sieht alle Bestellungen),
   - den **Gruppen-Link** (Mitmachen-Link) `/mitmachen/CODE` – den einen Link, den sie in die Klassen-, Mannschafts- oder
     Elterngruppe schickt. Er steht auch oben im Dashboard, in den Textvorlagen und als QR-Code auf Elternbrief, Flyer und Plakat.
     Bestellen kann man darüber nicht; jede:r erstellt sich damit nur den eigenen Bestell-Link.
2. **Teilnehmende tragen sich selbst ein** – Vorname und Initial (der Server kürzt auf „Lena M.“), persönlichen
   Bestell-Link `/s/CODE?t=<Schlüssel>` bekommen. Der Schlüssel ist zufällig je Person; nur darüber ordnet der Server
   Online-Bestellungen zu. Alte Links mit Teilnehmer-ID (`?t=t_…`) leiten auf den neuen Link um, solange die Aktion läuft.
3. **3 Wochen Bestellungen sammeln** – Verwandte bestellen **nur über die persönlichen Links**; Haustür-Bestellungen trägt
   die Kontaktperson im Dashboard ein (immer mit „Verkauft von“). **Jede Bestellung gehört zu einer Person** – sonst wäre
   unklar, in wessen Tüte die Ware landet. `/s/CODE` ohne (gültigen) Schlüssel zeigt keine Produktauswahl, sondern einen
   Hinweis und den Weg zum Mitmachen; der Server lehnt Bestellungen ohne gültigen Schlüssel ab (`bestellungSpeichern`).
   Ältere Bestellungen ohne Zuordnung (aus der Zeit des allgemeinen Sammel-Links) bleiben erhalten, lassen sich im Dashboard
   einer Person zuordnen und erscheinen in Pack- und Übergabeliste weiter als „ohne Zuordnung“. Eine bestehende Zuordnung
   lässt sich ändern, aber nicht mehr entfernen.
   - **Online-Bestellungen** werden zunächst „unbestätigt“ gespeichert. Die bestellende Person bekommt eine Mail mit
     Aufstellung, Summe und Bestätigungslink `/bestellung/…`; erst nach dem Klick auf „Bestellung bestätigen“ zählt die
     Bestellung (Zielbalken, Rangliste, Packliste, CSV, öffentliche Zahlen) und die Mail geht ans Team.
   - Unbestätigte Bestellungen verfallen nach 48 Stunden (`BESTAETIGUNG_STUNDEN` in `src/lib/brand.ts`), spätestens mit
     Bestellschluss. Endgültig löschen: Button „Verfallene löschen“ unter `/admin`.
   - **Haustür-Bestellungen** sind sofort bestätigt → Mail ans Team.
   - **Ändern und Stornieren:** Über denselben Link `/bestellung/…` können Bestellende ihre bestätigte Bestellung bis
     Bestellschluss ändern (gleiche Produktauswahl wie beim Sammel-Link) oder stornieren. Änderung → neue Aufstellung per
     Mail an die Person und kurzer Hinweis ans Team; Storno → Status „storniert“ (nicht gelöscht, zählt nirgends) und
     Hinweis ans Team. Nach Bestellschluss nur noch Anzeige mit „Änderungen bitte direkt mit der Gruppe klären“.
     Jede Änderung steht im Änderungsprotokoll der Bestellung (Spalte `aenderungen`), sichtbar unter `/admin`.
   - **Bestellverwaltung im Dashboard** (Tab „Bestellungen“): Die Tabelle zeigt alle Bestellungen mit Status
     (bestätigt, unbestätigt, storniert) und Statusfilter; es zählen nur bestätigte. Je Bestellung über „Verwalten“:
     bis Bestellschluss **bearbeiten** (Artikel, „Verkauft von“; bei Haustür-Bestellungen auch Name/E-Mail),
     **stornieren** und unbestätigte Sammel-Link-Bestellungen **manuell bestätigen** (z. B. nach Rückruf, Vermerk
     „von Kontaktperson bestätigt“). Dazu der Änderungsverlauf. Das Team bekommt bei jeder Änderung einen Hinweis,
     bei manueller Bestätigung die normale Bestellmail; Sammel-Link-Bestellende bekommen ihre geänderte Aufstellung.
   - **Verwaltungslink erneuern:** Button unten im Dashboard (alter Link sofort gesperrt, neuer per Mail) oder
     `/aktion/link-anfordern` mit Aktionscode + E-Mail der Kontaktperson. Die Antwort ist immer neutral („Falls die
     Angaben stimmen …“), sie verrät nicht, ob ein Code existiert. Begrenzt auf 5 Anfragen pro Stunde je Adresse und
     3 neue Links pro Stunde je Aktion. Erreichbar über „Mein Dashboard“ (Kopfzeile) und den Footer.
   - **Anmelden ohne Mail-Link:** Die Kontaktperson legt im Dashboard (Karte „Anmelden ohne Mail-Link“, nur mit
     Verwaltungslink) ein Passwort fest. Danach meldet sie sich unter `/aktion/anmelden` („Mein Dashboard“) mit Aktionscode
     und Passwort an und landet im Dashboard. Gespeichert wird nur ein scrypt-Hash (`aktionen.passwort_hash`,
     `src/server/passwort.ts`); falsche Angaben bekommen immer dieselbe Antwort, begrenzt auf 10 Versuche je Adresse in
     15 Minuten und 20 je Aktion pro Stunde. Der Aktionscode allein reicht nie: Er steht in jedem Bestell-Link.
   - **Aktionsübersicht als PDF** (`GET /api/aktionen/[code]/uebersicht`, `src/server/aktionPdf.ts`): Angaben, Ergebnis,
     Artikel je Produkt, Teilnehmende und jede bestätigte Bestellung, oben ein Prüf-Hinweis. Download im Dashboard
     (Karte rechts); ab Bestellschluss zusätzlich ein Hinweis oben, die PDF herunterzuladen und alles auf Richtigkeit zu
     prüfen, bevor die Rechnung bezahlt wird.
4. **Bestellschluss → wir kaufen ein und liefern** genau das Bestellte in einer Lieferung an die Lieferadresse der
   Kontaktperson, pro Person vorsortiert (Sammel-Einkaufsliste und Packliste im internen Bereich, siehe „Einkauf und
   Packlisten“; Packliste auch im Dashboard). **Versand übernehmen wir.** Liefertermin, Lieferstatus und die Ansprechperson im Team
   stehen im Dashboard der Kontaktperson (siehe „Aktionsstatus“).
5. **Verteilen, bar kassieren, abrechnen** – den Gruppenanteil je Produkt (`gruppenanteil` in `src/data/produkte.ts`) behält die
   Gruppe. Nach der Lieferung stellt das Team die Rechnung (PDF, per Mail und im Dashboard); die Kontaktperson zahlt bar, außerhalb der Website (Überweisung nur, wenn `RECHNUNG_IBAN` gesetzt ist)
   (keine Online-Zahlung). Der Mengenbonus (bzw. Geld-Belohnungen eines laufenden Kampagnenwegs) mindert den
   Rechnungsbetrag. Siehe „Rechnung und Zahlung“ und „Mengenbonus“.
6. **Admin „Abschließen“** (Seite der Aktion unter `/admin/aktionen/CODE`), sobald bezahlt ist – danach keine
   Bestellungen/Wahlen mehr. Ab hier läuft die Löschfrist (siehe „Löschkonzept“).

## Aktionsstatus, Notizen, Liefertermin

`vorbereitung → laufend → bestellschluss → eingekauft → geliefert → bezahlt → abgeschlossen`, daneben `pausiert` und
`storniert`. Vorbereitung, laufend und Bestellschluss ergeben sich aus Start- und Enddatum (`aktionStatus` in
`src/lib/berechnungen.ts`) – Bestellschluss wird also automatisch erreicht. Alle späteren Status setzt das Team.
Erlaubte Wechsel stehen zentral in `STATUS_UEBERGAENGE` (ein Schritt zurück ist zum Korrigieren möglich, Storno ist endgültig).

- **Übersicht** (`/admin`): Pipeline mit Filter je Status und Anzahl („In Arbeit“ = alles außer abgeschlossen/storniert),
  je Aktion Gruppe, Kontaktperson, Bestellschluss, Artikel, offener Betrag (siehe „Rechnung und Zahlung“) und Ansprechpartner.
- **Seite einer Aktion** (`/admin/aktionen/CODE`): Status wechseln, Bestellschluss **einmalig um 1–7 Tage** verlängern
  (solange laufend oder Bestellschluss, ab dem bisherigen Bestellschluss), pausieren, stornieren, Liefertermin setzen,
  Ansprechpartner zuweisen (aktive Konten mit Rolle Team oder Admin), Notizen (Anruf, Mail, Absprache, Sonstiges) und
  das Protokoll dieser Aktion.
- **Mails an die Kontaktperson** bei Verlängerung, Pause, Fortsetzen, Storno, „eingekauft“, „geliefert“ und geändertem
  Liefertermin – mit Dashboard-Link und Ansprechperson; Antworten gehen an die Ansprechperson. Korrekturen zurück lösen
  keine Mail aus.
- **Dashboard der Kontaktperson:** Lieferstatus und Liefertermin (sonst Schätzung: Bestellschluss + 7 Tage) in der
  Ablauf-Karte, Name, Telefon und E-Mail der Ansprechperson (Telefon pflegt ein Admin auf der Seite „Team“).
- **Pausiert:** Sammel-Link, Haustür-Erfassung und Mitmachen-Link nehmen nichts an; unbestätigte Sammel-Link-Bestellungen
  verfallen wie nach Bestellschluss. **Storniert:** startet wie „abgeschlossen“ die Löschfrist.
- Notizen sind nur intern sichtbar, erscheinen in der Auskunft für die Kontaktperson und werden beim Anonymisieren
  bzw. bei Löschung auf Anfrage gelöscht. Im Protokoll steht nur der Typ, nicht der Text.

## Einkauf und Packlisten

Grundlage sind immer nur bestätigte, nicht stornierte Bestellungen. Berechnet in `src/lib/berechnungen.ts`
(`einkaufsliste`, `packliste`); das Dashboard der Gruppe nutzt dieselbe Packliste.

- **Einkauf** (`/admin/einkauf`): alle Aktionen im Status Bestellschluss (optional nach Datum des Bestellschlusses
  gefiltert, optional auch schon eingekaufte), einzeln ab- und anwählbar. Summe je Produkt über alle gewählten Aktionen,
  aufgeteilt nach Aktion. Export als CSV (Semikolon, für Excel) und druckbare Seite mit Abhak-Kästchen.
- **Packliste** (`/admin/aktionen/CODE/packliste`, A4): Kopf mit Gruppe, Kontaktperson, Lieferadresse, Liefertermin;
  Gesamtmengen; je Teilnehmer eine Tüte mit Produkten und Mengen, danach die Sammel-Link-Bestellungen ohne Zuordnung
  (mit Namen der Bestellenden, übergibt die Kontaktperson). Optional „Beilage je Tüte“: je Tüte eine eigene Seite mit
  den einzelnen Bestellungen und dem bar zu kassierenden Betrag.
- **Etiketten** (Knopf auf der Packliste): CSV mit `Name;Aktionscode;Artikel`, eine Zeile je Tüte, für den Etikettendrucker.
- **Lieferadresse der Kontaktperson:** beim Anlegen freiwillig, sonst im Dashboard (Karte „Lieferadresse“). Die
  Kontaktperson ändert sie selbst bis zum Einkauf, danach nur das Team (Seite der Aktion, protokolliert ohne die Adresse).
  Ohne Adresse lässt sich eine Aktion nicht als „eingekauft“ markieren; die Übersicht zeigt „Lieferadresse fehlt“.
  Fehlt sie 3 Tage vor Bestellschluss (`LIEFERADRESSE_ERINNERUNG_TAGE`) noch, bekommt die Kontaktperson einmal eine
  Erinnerungsmail – täglich über `GET /api/cron/erinnerungen` (gleiches `CRON_SECRET` wie beim Lösch-Cron; Vercel:
  07:00 UTC über `vercel.json`, Coolify: zweiter Scheduled Task mit `curl … /api/cron/erinnerungen`).
  Die Adresse erscheint nie öffentlich, steht in der Auskunft und wird mit der Aktion anonymisiert.

## Mengenbonus

Gilt für jede Aktion, für die keine Kampagne läuft (derzeit alle – der Kampagnenweg ruht, bis es Partner für die
Belohnungen gibt; im Admin unter „Kampagnen“ deaktivieren). Zählt bestätigte Artikel der ganzen Aktion:

- ab `ETAPPENBONUS_AB` (100) Artikeln einmalig `ETAPPENBONUS` (5 €),
- für jeden Artikel über `STAFFEL_AB` (150) zusätzlich `STAFFEL_JE_ARTIKEL` (0,50 €), nicht rückwirkend.

Beispiel 200 Artikel: 5 € + 50 × 0,50 € = 30 €. Werte in `src/lib/brand.ts`, Berechnung `mengenBonus` in
`src/lib/berechnungen.ts`. Der Bonus steht als Gutschrift auf der Rechnung (mindert den Zahlbetrag) und in der Abrechnung
im Dashboard; in den Kennzahlen zählt er als Kosten der Belohnungen (`belohnungsKosten`). Läuft für eine Aktion eine
Kampagne, gilt nur deren Weg, nie beides. Startseite (Abschnitt „Mengenbonus“) und FAQ lesen die Konstanten.

Kampagnenweg (wie im Finanzplan, ruht derzeit): drei Spuren, Stufen 10–130 Artikel, Ziel 140 (50 € in die Abikasse); Wahl im
Dashboard, Bearbeitung und Budgetprüfung unter `/admin/kampagnen`.

## Hosting (Empfehlung)

**Derzeit laufen Produktion und Staging auf einem Raspberry Pi** – siehe „Raspberry Pi: Produktion und Staging“. Die
folgenden Varianten sind der Weg, wenn das Volumen dafür zu groß wird (Umzug: Backup einspielen, Variablen übernehmen).

**Vercel Pro + Neon (beide in Frankfurt).** Kein Server zu pflegen, Deploy per Git-Push.

1. Neon-Projekt anlegen, Region **Frankfurt (aws-eu-central-1)**, Verbindungs-URL kopieren (`…?sslmode=require`).
2. Repository bei Vercel importieren; Funktions-Region **Frankfurt (fra1)** einstellen.
3. Umgebungsvariablen aus `.env.example` bei Vercel eintragen – mindestens `DATABASE_URL`, `ADMIN_ERSTE_EMAIL`,
   `NEXT_PUBLIC_SITE_URL`, SMTP-Daten, `BESTELL_MAIL_AN`, `CRON_SECRET`; `DEMO_DATEN=false`,
   `NEXT_PUBLIC_PROTOTYP=false`. Den täglichen Lösch-Cron legt `vercel.json` an.
4. Deploy. `npm run build` spielt vorher automatisch die Datenbank-Migrationen ein (`scripts/migrate.mjs`).
5. Eigene Domain verbinden, dann `NEXT_PUBLIC_SITE_URL` anpassen und neu deployen.

Wichtig bei Vercel (Serverless): **Ohne `DATABASE_URL` und ohne SMTP funktioniert es dort nicht** – die lokale
Datenbank und der Ordner `postausgang/` brauchen ein beschreibbares Dateisystem.

**Günstige Alternative: Hetzner Cloud (CX23) + Coolify** – ein Server in Deutschland für App und Postgres. Deutlich
billiger, aber jemand im Team muss Updates und Backups betreuen. Build-Befehl `npm run build`, Start `npm start`.
Den Lösch-Cron dort als „Scheduled Task“ anlegen (siehe „Löschkonzept“).

`NEXT_PUBLIC_*`-Variablen werden beim Build eingebaut – nach Änderung neu deployen. Das gilt auch für `UMGEBUNG` und
`FEHLER_DSN` (Band, Indexierung und Browser-Fehlermelder entstehen beim Build).

Überwachung, Backups, Wiederherstellung, Mail-Zustellbarkeit und die **Checkliste für den Livegang**: [`docs/betrieb.md`](docs/betrieb.md).

## Raspberry Pi: Produktion und Staging

Produktion und Staging laufen als zwei getrennte Installationen auf einem Raspberry Pi 5 (64-Bit Raspberry Pi OS,
Node 22, PostgreSQL 17 lokal). Beide Apps lauschen nur auf `127.0.0.1`.

| | Staging | Produktion |
|---|---|---|
| Ordner | `/opt/sparschwabe-staging` | `/opt/sparschwabe-produktion` |
| Dienst (systemd), Port | `sparschwabe-staging`, 3000 | `sparschwabe-produktion`, 3001 |
| Öffentlich über | Tailscale Funnel (`https://<name>.ts.net`) | Cloudflare Tunnel (`https://www.<domain>`) |
| Datenbank | `sparschwabe` | `sparschwabe_produktion` (eigene Rolle, Staging kommt nicht hinein) |
| Ausrollen | automatisch bei grüner CI auf `main` | nur per Release-Tag `v*` |
| Backups | – | täglich 02:30, lokal + verschlüsselt außer Haus |

Konfiguration jeweils in `<Ordner>/.env.production` (nie committen, steht in `.gitignore`), mit `UMGEBUNG=staging` bzw.
`UMGEBUNG=produktion`.

**Staging ausrollen:** Jeder Push auf `main` läuft durch die CI; ist sie grün, rollt „Deploy Staging“
(`.github/workflows/deploy-staging.yml`) genau diesen Commit aus. Von Hand: Actions → „Deploy Staging“ → „Run workflow“.

**Produktion ausrollen (Release):** erst auf Staging prüfen (Ablauf unter „Staging (Testumgebung)“), dann

- GitHub → Releases → „Draft a new release“ → neuer Tag, z. B. `v1.2.0`, auf `main` → „Publish release“, oder
- `git tag v1.2.0 && git push origin v1.2.0`.

„Deploy Produktion“ (`.github/workflows/deploy-produktion.yml`) rollt den Tag nur aus, wenn sein Commit auf `main` liegt
und die CI für genau diesen Commit grün war (läuft sie noch, wartet der Workflow bis zu 20 Minuten).

**Rollback:** Actions → „Deploy Produktion“ → „Run workflow“ → älteren Tag eintragen. Migrationen werden dabei nicht
zurückgedreht: Der ältere Code läuft mit dem neueren Schema, deshalb Migrationen nur additiv. Eine Migration, die Spalten
löscht oder umbenennt, kommt erst in ein Release, wenn kein älteres Release sie mehr braucht.

**Was beim Ausrollen passiert** (`scripts/deploy-pi.sh`, für beide gleich): Stand holen (muss auf `main` liegen),
`npm ci` nur bei geändertem `package-lock.json`, Build mit Migrationen in den gerade **nicht** laufenden Build-Ordner
(`.next-a` bzw. `.next-b` – die Seite bleibt während des Builds erreichbar), Dienst neu starten, `/api/health` muss mit
dem neuen Commit antworten. Sonst läuft automatisch wieder der alte Stand. Was gerade läuft: `<Ordner>/.stand` bzw.
`commit` in `/api/health`. Von Hand auf dem Pi:

```bash
/opt/sparschwabe-staging/scripts/deploy-pi.sh
APP_ORDNER=/opt/sparschwabe-produktion DIENST=sparschwabe-produktion HEALTH_URL=http://127.0.0.1:3001/api/health \
  /opt/sparschwabe-produktion/scripts/deploy-pi.sh v1.2.0
```

**Crons und Backup** (crontab des App-Nutzers, Ausgabe: `journalctl -t sparschwabe-cron`):
`scripts/pi/backup-produktion.sh` um 02:30, `scripts/pi/cron.sh <instanz> loeschen|erinnerungen` um 03:00/07:00
(Staging) bzw. 03:05/07:05 (Produktion). Die Skripte lesen `CRON_SECRET` aus der jeweiligen `.env.production`; dort
stehen auch die Heartbeat-Adressen (`HEARTBEAT_*`) und das Backup-Ziel (`BACKUP_KOPIE_ZIEL`, `BACKUP_AGE_EMPFAENGER`).
Backups und Wiederherstellung: [`docs/betrieb.md`](docs/betrieb.md).

**Einrichtung** (einmalig; das Skript ist mehrfach ausführbar):

1. Pi mit Raspberry Pi OS (64 Bit), Node 22, PostgreSQL und Tailscale; Staging-Ordner mit `.env.production`
   (`UMGEBUNG=staging`) und `tailscale funnel --bg 3000`.
2. GitHub-Runner (Repo → Settings → Actions → Runners → „New self-hosted runner“, Linux ARM64) unter dem Nutzer, dem die
   Ordner gehören, mit Label `pi` registrieren (`./config.sh … --labels pi`) und als Dienst starten
   (`sudo ./svc.sh install && sudo ./svc.sh start`). Nur für private Repositories – bei einem öffentlichen Repository
   könnte fremder Code aus Pull Requests auf dem Pi laufen.
3. `sudo bash scripts/pi/einrichten.sh`: Pakete (`age`, `unattended-upgrades`, `cloudflared`), beide Dienste,
   Produktions-Datenbank und -`.env.production` (Zufallswerte für Datenbank-Passwort und `CRON_SECRET`), sudo-Regel für
   den Neustart ohne Passwort, Backup-Ordner, crontab. Eine alte Beta-Einrichtung (`/opt/sparschwabe`, Dienst
   `sparschwabe`) zieht dabei nach Staging um.
4. `/opt/sparschwabe-produktion/.env.production` vervollständigen, ersten Release-Tag setzen.
5. Domain und Cloudflare Tunnel (unten), Backup außer Haus (`docs/betrieb.md` → „Backups“).

Hinter Funnel und Tunnel kommen Anfragen als `127.0.0.1:<port>` an; Weiterleitungen nutzen deshalb `X-Forwarded-Host`
(`src/middleware.ts`). `IP_KOPFZEILE`: auf Staging leer (Funnel hängt die Client-IP an `x-forwarded-for` an), in
Produktion `cf-connecting-ip` – erst setzen, wenn der Tunnel steht.

### Domain und Cloudflare Tunnel (Produktion)

Der Tunnel baut eine ausgehende Verbindung zu Cloudflare auf – keine Portfreigabe am Router, die Heim-IP bleibt verborgen.

1. Domain bei Cloudflare hinzufügen (Free-Tarif reicht), Nameserver beim Registrar auf die von Cloudflare umstellen.
2. Auf dem Pi als App-Nutzer: `cloudflared tunnel login` (Link im Browser öffnen, Domain wählen),
   `cloudflared tunnel create sparschwabe-produktion`, dann `cloudflared tunnel route dns sparschwabe-produktion www.<domain>`
   und dasselbe für `<domain>`.
3. Zugangsdatei `~/.cloudflared/<tunnel-id>.json` nach `/etc/cloudflared/` kopieren und `/etc/cloudflared/config.yml`
   anlegen, danach `sudo cloudflared service install` (Dienst `cloudflared`, startet beim Booten):

   ```yaml
   tunnel: <tunnel-id>
   credentials-file: /etc/cloudflared/<tunnel-id>.json
   ingress:
     - hostname: www.<domain>
       service: http://127.0.0.1:3001
     - hostname: <domain>
       service: http://127.0.0.1:3001
     - service: http_status:404
   ```

4. Im Cloudflare-Dashboard: Redirect Rule `<domain>` → `https://www.<domain>` (301), „Always Use HTTPS“ an; Rocket
   Loader, E-Mail-Adressen-Verschleierung und Web Analytics aus; keine Cache-Regel „Cache Everything“. Mail-Einträge
   (SPF, DKIM, DMARC, Bounce) als **„DNS only“** (graue Wolke), sonst schlägt die Prüfung beim Mail-Dienst fehl.
5. In der `.env.production` der Produktion `NEXT_PUBLIC_SITE_URL=https://www.<domain>`, `IP_KOPFZEILE=cf-connecting-ip`
   und die Mail-Werte setzen, neu ausrollen (Run workflow mit dem laufenden Tag).

Cloudflare ist ein US-Anbieter, bei dem die verschlüsselte Verbindung endet: in der Datenschutzerklärung als
Auftragsverarbeiter mit Drittlandübermittlung (USA) nennen.

## Staging (Testumgebung)

Vor jedem größeren Release erst auf Staging prüfen. Staging ist eine zweite Installation mit **eigener Datenbank**:
gelbes Band „TESTUMGEBUNG“ oben auf jeder Seite, nie indexierbar, und **alle Mails gehen an `STAGING_MAIL_AN`**
(Betreff mit `[Staging]`; ohne die Variable verschickt Staging mit SMTP gar keine Mails).

**Vercel + Neon**

1. In Neon einen eigenen Branch oder eine eigene Datenbank `sparschwabe_staging` anlegen (nie die Produktionsdatenbank).
2. Bei Vercel ein **zweites Projekt** aus demselben Repository anlegen (z. B. `sparschwabe-staging`), Production Branch
   `staging` (oder `main`, wenn Produktion aus Tags/einem Release-Branch kommt), Region Frankfurt.
3. Umgebungsvariablen wie in Produktion, aber: `UMGEBUNG=staging`, `STAGING_MAIL_AN=team@eure-domain.de`,
   `DATABASE_URL` = Staging-Datenbank, eigenes `CRON_SECRET`, `NEXT_PUBLIC_SITE_URL=https://staging.eure-domain.de`,
   `NEXT_PUBLIC_PROTOTYP=false`, `DEMO_DATEN=false` (oder `true` zum Vorführen), `NEXT_PUBLIC_INDEXIERUNG` weglassen.
4. Domain `staging.eure-domain.de` verbinden; optional Vercel „Deployment Protection“ (Passwort/Vercel-Login) einschalten.
5. Crons laufen über `vercel.json` auch auf Staging (eigene Datenbank, also unschädlich).

**Hetzner + Coolify**

1. In Coolify eine zweite Anwendung und eine zweite Postgres-Ressource (Staging) anlegen.
2. Gleiche Build-/Start-Befehle, Umgebungsvariablen wie oben (Punkt 3), Domain `staging.eure-domain.de`.
3. Scheduled Tasks für die Crons mit dem Staging-`CRON_SECRET`.

**Ablauf:** auf Staging deployen → `/api/health` = 200 → `/admin/betrieb` ohne Konfigurationshinweise → Aktion anlegen,
bestellen, bestätigen (Mails kommen bei `STAGING_MAIL_AN` an) → erst dann Produktion deployen.

## Interner Bereich: Konten, Rollen, Protokoll

Jedes Teammitglied hat ein eigenes Konto (Tabelle `admin_nutzer`). Ein Passwort gibt es nicht:

1. `/admin/login` → E-Mail-Adresse eingeben → Mail mit Anmeldelink (15 Minuten gültig, nur einmal verwendbar).
   Lokal ohne SMTP liegt die Mail in `postausgang/`.
2. Link öffnen → „Jetzt anmelden“ (erst der Klick löst den Link ein, damit Mail-Scanner ihn nicht verbrauchen).
3. Die Sitzung gilt 8 Stunden und liegt in der Datenbank (`admin_sitzungen`). „Abmelden“ löscht sie. Mit
   „Dieses Gerät merken“ (beim Anmelden vorausgewählt) gilt sie 30 Tage und verlängert sich bei Nutzung
   (`GERAET_MERKEN_TAGE` in `src/lib/adminAuth.ts`); ein Admin kann unter „Team“ alle Sitzungen einer Person beenden.

| Rolle | Darf |
|---|---|
| Nur lesen | alles sehen (ohne Verwaltungslinks der Gruppen), nichts ändern – schreibende APIs antworten mit 403 |
| Team | zusätzlich Aktionen bearbeiten (Status, Bestellschluss verlängern, Liefertermin, Ansprechpartner, Notizen; später Zahlungen) |
| Admin | zusätzlich Seite „Team“ (Konten anlegen, Rolle ändern, deaktivieren, Sitzungen beenden), Kampagnen, Löschfunktionen (Löschfrist, Löschung auf Anfrage, verfallene Bestellungen, Demo-Reset) |

- **Team** (`/admin/team`): Konten werden nie gelöscht, nur deaktiviert – das beendet sofort alle Sitzungen der Person,
  und sie kann keinen Anmeldelink mehr anfordern. Mindestens ein aktiver Admin bleibt immer erhalten.
- **Protokoll** (`/admin/protokoll`): Jede schreibende Admin-API schreibt einen Eintrag (Zeitpunkt, Person, Aktion,
  betroffene Aktion bzw. Datensatz, Details), dazu Anmeldungen und der tägliche Lösch-Cron (als „System“). Filter nach
  Aktion und Person. Auskunft und Löschung auf Anfrage stehen dort nur mit Anzahlen, ohne die E-Mail-Adresse.
- **Betrieb** (`/admin/betrieb`, alle Rollen): Umgebung, Version, Datenbank, Fehlerdienst, Konfigurationshinweise und
  Mail-Protokoll (Empfänger-Typ, Betreff, Status – ohne Adresse und Inhalt; Filter „Nur fehlgeschlagene“). Rolle Admin:
  „Testmail an mich“ (SPF/DKIM/DMARC prüfen) und „Testfehler auslösen“ (prüft Fehlerdienst und Bereinigung).

**Ersteinrichtung:** Gibt es noch kein Konto, legt `ADMIN_ERSTE_EMAIL` beim ersten Start einen Admin an (Name = Teil vor
dem @, auf der Seite „Team“ änderbar). Danach hat die Variable keine Wirkung mehr; weitere Konten legt ein Admin an.

**Übergang vom gemeinsamen Passwort:** `ADMIN_PASSWORT` und `ADMIN_SECRET` entfallen und werden nicht mehr gelesen.
1. `ADMIN_ERSTE_EMAIL` beim Hoster (bzw. in `.env.local`) eintragen, SMTP muss funktionieren.
2. Deployen – die Migration `0006_admin_konten` legt die Tabellen an, beim Start entsteht das erste Konto.
3. Bisherige Anmeldungen sind ungültig; alle melden sich neu per Mail-Link an. Der erste Admin legt die übrigen Konten an.
4. `ADMIN_PASSWORT` und `ADMIN_SECRET` beim Hoster löschen.

## Rechtsseiten

Impressum (`/impressum`), Datenschutzerklärung (`/datenschutz`), Nutzungsbedingungen für Gruppen
(`/nutzungsbedingungen`) und Hinweise für Bestellende (`/hinweise-bestellende`) sind Markdown-Dateien in
`src/content/recht/`. Juristentexte dort einsetzen – ohne Code-Änderung, danach neu deployen.

- Kopfzeile `titel:` und `stand:` zwischen `---`; Überschriften `##`/`###`, Absätze, Listen (`-`, `1.`), Zitate (`>`),
  `**fett**`, `*kursiv*`, Links `[Text](/pfad)`, Zeilenumbruch mit zwei Leerzeichen am Zeilenende. HTML wird nicht
  ausgeführt, sondern als Text angezeigt (Renderer: `src/lib/markdown.tsx`).
- Werte wie `{{LOESCHFRIST_TAGE}}`, `{{BESTAETIGUNG_STUNDEN}}`, `{{AKTION_DAUER_TAGE}}`, `{{AUSZAHLUNG_TAGE}}`, `{{BRAND}}`
  werden beim Build eingesetzt (`src/server/rechtstexte.ts`).
- Offene Stellen als `[Platzhalter: …]` schreiben: Sie werden gelb markiert, und oben steht „Entwurf“, solange noch eine
  vorkommt.
- Verlinkt: alle vier im Footer; Sammel-Link, Mitmachen- und Bestellseite haben eine schmale Fußzeile mit Impressum,
  Datenschutz und Hinweisen für Bestellende; „Aktion starten“ verlinkt Nutzungsbedingungen und Datenschutz, die
  Bestätigungsmail die Hinweise für Bestellende, die Mail an die Kontaktperson die Nutzungsbedingungen.

## Rechnung und Zahlung

Eine Berechnung für alles: `rechnungFuerAktion` in `src/lib/berechnungen.ts`. Basis sind die bestätigten, nicht
stornierten Bestellungen. Je Produkt: Menge × (Verkaufspreis − Gruppenanteil), brutto. Summen getrennt nach
Steuersatz (7 % / 19 % aus `src/data/produkte.ts`), Netto und Steuer je Satz auf Cent gerundet (nicht je Position).
Mengenbonus bzw. Geld-Boni vom Kampagnenweg (`bonusKasse`, Extra für Platz 1) stehen als Gutschrift darunter und mindern den Zahlbetrag,
nicht die Steuer; Sachleistungen erscheinen nicht. Dashboard, Rechnung, Seite der Aktion, Übersicht und
„Offene Beträge“ zeigen dieselben, auf dem Server berechneten Werte (`src/server/rechnungen.ts`).

- **Rechnung** (Seite der Aktion, Karte „Rechnung & Zahlungen“, Rolle Team): ab Status „geliefert“ und mit Liefertermin
  (= Leistungsdatum) einen **Entwurf** erstellen (ohne Nummer, PDF mit „ENTWURF“), prüfen, dann **stellen**. Erst dann
  gibt es Nummer, Rechnungsdatum und Fälligkeit; der Inhalt (Positionen, Summen, Empfänger, Absender, Bankdaten) ist
  eingefroren. Hat sich seit dem Entwurf etwas geändert, lehnt „Stellen“ ab – Entwurf neu berechnen. Eine gestellte
  Rechnung wird nie geändert: **Korrektur = Stornieren** (Stornorechnung mit eigener Nummer und negativen Beträgen)
  und neue Rechnung. Nach dem Stellen ist der Kampagnenweg der Gruppe fest.
- **Rechnungsnummern** lückenlos und eindeutig, Format `RECHNUNG_NUMMER_FORMAT` (Standard `SW-{JAHR}-{NR}` →
  `SW-2026-0001`, mit `{JAHR}` je Jahr neu ab 1). Der Zähler steht in der Tabelle `rechnungs_zaehler` und wird in
  derselben Transaktion erhöht, in der die Rechnung gestellt wird – bewusst keine Postgres-Sequenz, deren Werte bei
  abgebrochenen Transaktionen verloren gehen.
- **Rechnungsempfänger:** ohne Angabe die Gruppe, z. Hd. der Kontaktperson, an die Lieferadresse. Abweichend (z. B.
  Verein, Kassenwart:in) beim Anlegen optional oder auf der Seite der Aktion; wirkt nur auf künftige Rechnungen.
- **PDF** serverseitig mit `pdf-lib` (`src/server/rechnungPdf.ts`; reines JavaScript, ein echtes PDF lässt sich als
  Anhang mailen und unverändert archivieren). Download im internen Bereich und im Dashboard
  (`/api/aktionen/CODE/rechnungen/ID?k=…`, Entwürfe nur intern), Versand an die Kontaktperson per Knopf
  („Per Mail senden“, PDF im Anhang).
- **Absender, Steuer- und Bankdaten** aus Umgebungsvariablen (`RECHNUNG_*`, siehe „Konfiguration“), Zahlungsziel
  Standard 14 Tage. `RECHNUNG_KLEINUNTERNEHMER=true`: keine Steuer ausweisen, Hinweis nach § 19 UStG. Fehlt etwas für
  eine vollständige Rechnung, warnt die Seite der Aktion; im Betriebsmodus (`NEXT_PUBLIC_PROTOTYP=false`) lässt sich
  dann keine Rechnung stellen.
- **Dashboard „Abrechnung“:** Umsatz der Gruppe, euer Anteil, Boni, Betrag an uns, Zahlungsziel, Bankverbindung und
  Verwendungszweck (Rechnungsnummer, vorher Aktionscode). Vor der Rechnung „vorläufig“, danach mit PDF; „bezahlt“,
  sobald das Team den Status gesetzt hat.
- **Zahlungseingang** (Seite der Aktion): Betrag, Datum, bar/Überweisung, Notiz; Teilzahlungen möglich, versehentliche
  Einträge lassen sich löschen. Offen = Rechnungsbetrag − Zahlungen (nach „bezahlt“ und bei Storno 0). Ist der Betrag
  gedeckt, schlägt die Seite „Als bezahlt markieren“ vor – das Team bestätigt. **Offene Beträge** (`/admin/abrechnung`):
  offene Rechnungen nach Fälligkeit, überfällige rot, darunter gelieferte Aktionen ohne Rechnung.
- Protokoll: Entwurf, Stellen, Storno, Versand, Rechnungsempfänger, Zahlungen (ohne Notiztext und ohne Anschrift).
- Nicht enthalten: Online-Zahlung, Bankabgleich, DATEV-Export.

## Übergabeliste (nach der Lieferung)

- Ab Status **geliefert** (auch bezahlt/abgeschlossen) zeigt das Dashboard den Tab **„Übergabe“** und öffnet ihn einmalig
  von selbst. Je Bestellung: Besteller, Ware, Betrag und zwei Haken **übergeben** und **kassiert**, gruppiert nach
  Teilnehmer (wer was verteilt), Sammel-Link-Bestellungen ohne Zuordnung zuletzt. Filter „Alle / Nur offene“.
- Summen oben: zu kassieren gesamt (= Umsatz aus der Bestelltabelle), bereits kassiert, noch offen, offene Übergaben.
- Die Haken speichert der Server mit Zeitpunkt (`bestellungen.uebergeben_am`, `kassiert_am`, Migration 0010).
  Setzen nur mit gültigem **Verwaltungslink** (`POST /api/aktionen/[code]/uebergabe`); über eine Admin-Sitzung ohne Link
  nur lesen. Nach der Anonymisierung nicht mehr änderbar.
- Hinweis im Dashboard: Der Betrag an uns richtet sich nach der Rechnung, nicht nach dem, was kassiert wurde.
- **Druckansicht** `/uebergabe/[code]` (ohne Website-Rahmen): alle Teilnehmenden je eine Seite, oder `?t=<Teilnehmer-ID>`
  bzw. `?t=ohne` für einen Block.
- **Teilnehmende** sehen über ihren persönlichen Link ihre eigene Liste (`/s/[code]/uebergabe?t=<Schlüssel>`, Knopf
  „Meine Übergabeliste“ auf der Bestellseite nach der Lieferung): nur eigene Bestellungen, ohne E-Mail-Adressen, Haken nur lesen.
- Berechnung: `uebergabeliste` in `src/lib/berechnungen.ts`.

## Start-Assistent und Druckmaterial

- **Start-Assistent** oben im Dashboard, solange gesammelt wird (Vorbereitung, laufend, pausiert) und die Aktion jung ist
  (`START_ASSISTENT_TAGE`, Standard 7 Tage ab Start) oder die Checkliste noch unvollständig ist. Fünf Schritte:
  Team informieren, Gruppen-Link teilen, erste Bestellung, persönliche Links an die Familien, Lieferadresse eintragen.
  „Erste Bestellung“ und „Lieferadresse“ haken sich aus den Daten ab; Gruppen-Link und persönliche Links auch (erste:r
  Teilnehmende bzw. erste bestätigte Online-Bestellung; die Schritt-ID heißt intern weiter `sammellink`), lassen sich
  aber auch von Hand abhaken.
- Von Hand gesetzte Haken speichert der Server mit Zeitpunkt (`aktionen.start_haken`, Migration 0011). Setzen nur mit
  gültigem **Verwaltungslink** (`POST /api/aktionen/[code]/start`); über eine Admin-Sitzung ohne Link nur lesen.
- Dashboard-Tab **„Materialien“** (bis zum Bestellschluss): Textvorlagen für **WhatsApp**, **E-Mail** und **Elternbrief**
  (bei Vereinen „Infobrief“) mit Gruppenname, Projekt, Ziel, Bestellschluss und Gruppen-Link – kopieren, per WhatsApp
  teilen bzw. im Mailprogramm öffnen.
- **Druckvorlagen** `/druck/[code]/[vorlage]?format=…` (ohne Website-Rahmen, Zugriff wie das Dashboard), gedruckt über den
  Druckdialog des Browsers (dort auch „Als PDF speichern“); Seitengröße setzt die Vorlage selbst:
  - `elternbrief` – A4 hoch, Brief mit QR-Code, Bestellschluss und Zielbalken
  - `flyer` – `a5` oder `a4-2` (zwei A5-Flyer auf A4 quer, mit Schnittlinie)
  - `plakat` – `a4` oder `a3`, Zielbalken mit Vierteln zum Ausmalen
  - `bestellzettel` – A4 quer: alle Produkte mit `imKatalog: true` außer `nurKontaktperson` (Preis, Inhalt, Grundpreis)
    in derselben Reihenfolge wie die Haustür-Erfassung; Spalten „Verkauft von“, Kundin/Kunde, E-Mail (freiwillig), Menge je Produkt, Betrag;
    Hinweis auf Barzahlung bei Übergabe.
- **QR-Code** führt auf den Gruppen-Link (`/mitmachen/CODE`, Adresse der aufgerufenen Seite). Der Bestellzettel hat
  keinen QR-Code mehr (online bestellt man nur über einen persönlichen Link). Erzeugt im Browser mit
  `qrcode-generator` (klein, ohne Abhängigkeiten, keine externen Dienste); `src/lib/qr.ts`, `src/components/QrCode.tsx`.
  In den Tests liest `jsqr` (nur Entwicklungsabhängigkeit) den Code zurück und prüft die Adresse.
- Texte: `src/lib/vorlagen.ts`; Checkliste: `src/lib/startAssistent.ts`.

## Kennzahlen

- Seite **„Kennzahlen“** (`/admin/kennzahlen`, alle Rollen) mit Filter nach Zeitraum (Startdatum der Aktion) und
  Aktionstyp; **CSV** exportiert alle Abschnitte in eine Datei. Berechnet wird alles auf dem Server
  (`GET /api/admin/kennzahlen?von=…&bis=…&typ=…`, `kennzahlen` in `src/lib/kennzahlen.ts`) aus den bestehenden Funktionen
  `aktionKennzahlen`, `wegStand`, `kampagnenBudget` und der Abrechnung (`ladeAbrechnungen`).
- Inhalt: Aktionen gestartet/abgeschlossen/storniert je Monat (abgeschlossen und storniert nach Tag des Statuswechsels),
  **Artikel je teilnehmender Person** und je Aktion (Durchschnitt und Median), Umwandlung (Eingetragene mit mindestens
  einer Bestellung), Anteil Sammel-Link an Bestellungen und Umsatz, Umsatz, Gruppenanteil, Rechnungsbeträge, offene
  Beträge, Deckungsbeitrag je Aktion, Kampagnenweg (gewählte Spuren je Stufe, Kosten gegen das Budget), beliebteste
  Produkte (auch auf der Übersicht, `topProdukte`).
- Artikel je Person/Aktion und Umwandlung zählen nur Aktionen nach Bestellschluss (ohne Storno); Sammel-Link-Bestellungen
  ohne „Verkauft von“ zählen bei keiner Person. Stornierte Aktionen fehlen bei Geld, Produkten und Kampagnenweg.
- **Deckungsbeitrag** = Rechnungsbetrag netto (vor Gutschriften) − Einkauf − Kosten des Kampagnenwegs (`kostenUns`, enthält
  die Geld-Boni) − Pack- und Betreuungspauschale. **Einkaufspreise und Pauschalen sind Annahmen** in
  `src/server/kalkulation.ts` – bewusst nicht in `src/data/produkte.ts` oder `src/lib/brand.ts`, weil beide auch im
  Browser-Code der öffentlichen Seiten landen. Die Datei nur aus `src/app/api/admin/kennzahlen/` importieren (ein Test
  prüft das und dass keine öffentliche API Einkauf oder Deckungsbeitrag liefert). Fehlt ein Produkt, zählt es mit 0 €
  und die Seite weist darauf hin.

## Mails

- **Alle Vorlagen** stehen in `src/server/mailvorlagen.ts`; jede beschreibt Empfänger, Betreff und Inhalt als
  **Bausteine** (Absatz, Knopf mit Ersatz-Link, Link, Tabelle, Kleingedrucktes, vorformatierter Block für Team-Mails).
- **Gemeinsames Layout** (`mailInhalt` in `src/server/mailLayout.ts`): Kopf mit Marke, Inhalt, Fuß mit Website, Impressum
  und Datenschutz – als HTML (Tabellen und Inline-Styles, damit Outlook und Webmailer es gleich zeigen, lange Links
  brechen auf dem Handy um) und als Textfassung mit denselben Links. Eingaben werden im HTML immer maskiert.
- **Neue Mail:** Funktion in `mailvorlagen.ts` ergänzen, mit `sendeMailSicher()` aus `@/server/mail` verschicken und in
  `tests/server/mailvorlagen.test.ts` in die Liste aufnehmen (der Test schlägt sonst fehl).
- Ansehen lokal: Mail auslösen und die `.eml` aus `postausgang/` im Mailprogramm öffnen.

## Anfragen: Kontakt, Rückruf, Musterpaket, Hersteller & Partner

- **Öffentlich:** `/kontakt` mit Auswahl „Nachricht“, „Rückruf“ (Name, Telefon, Uhrzeit; E-Mail optional) und „Musterpaket“
  (Gruppe und Versandadresse). Direktlinks: `/kontakt?art=rueckruf`, `/kontakt?art=musterpaket`. Für Unternehmen gibt es
  `/partner` („Für Hersteller & Partner“, nur im Footer verlinkt): Produkt fürs Sortiment (Kategorie, Stand der
  Pflichtangaben) oder Belohnung für den Kampagnenweg. Alle Formulare schicken an `POST /api/anfragen` (Feld `art`,
  Prüfung in `src/lib/anfragen.ts`, Bot-Schutz, Rate-Limit). `POST /api/kontakt` bleibt für alte Formulare bestehen.
- **Gespeichert** in `kontaktanfragen` (Spalten `art`, `daten` für art-spezifische Angaben). Das Team bekommt eine Mail;
  im Mail-Protokoll steht nie ein Name oder Firmenname im Betreff.
- **Intern:** `/admin/anfragen` mit Filter nach Art und Status (Neu, In Bearbeitung, Erledigt, Abgelehnt). Status,
  Wiedervorlage-Datum und interne Notiz setzt die Rolle team; fällige Wiedervorlagen offener Anfragen stehen oben. Jede
  Änderung kommt ins Protokoll (nur Art, Status, Wiedervorlage, ohne Inhalte). Die Übersicht `/admin` zeigt die offenen Anfragen.
- **Löschfrist:** `LOESCHFRIST_TAGE` ab der letzten Bearbeitung (sonst ab Eingang); eine spätere Wiedervorlage hält die Anfrage.

## Empfehlungsprogramm (Werbeprämie)

Wer uns Gruppen (Vereine, Schulklassen, Abschlussjahrgänge) vermittelt, bekommt je abgeschlossener Aktion eine Prämie. Geld fließt nie über die Website.

- **Anmeldung** auf `/empfehlen` (öffentlich, Bot-Schutz, Rate-Limit): Name, E-Mail, „volljährig“ und Teilnahmebedingungen.
  Per Mail kommen der Empfehlungscode (`E-XXXXXX`), der Link zum Weitergeben (`/aktion-starten?empfehlung=E-XXXXXX`) und ein
  geheimer Statuslink (`/empfehlen/status/<token>`: geworbene Gruppen, Stand, Prämie – keine Kontaktdaten der Gruppe).
  Einstiege: hervorgehobener Punkt „Empfehlen“ in der Hauptnavigation, Hinweis-Band (`src/components/EmpfehlenTeaser.tsx`)
  auf Startseite, „Für Vereine“ und „Für Schulklassen“, eine FAQ-Antwort und der Footer.
  Gleiche Adresse noch einmal → dieselbe Mail mit demselben Code; die Antwort der Seite verrät nicht, ob es die Adresse gibt.
- **Code beim Anlegen:** aus dem Link vorbelegt oder von Hand eingetippt, nur für die Typen in `EMPFEHLUNG_TYPEN`
  (`src/lib/brand.ts`, derzeit alle Gruppentypen). Unbekannte Codes, andere Typen und Selbstempfehlung (gleiche E-Mail wie die
  Kontaktperson) verhindern das Anlegen nicht – die Aktion entsteht dann ohne Empfehlung. Nachträglich wird nichts zugeordnet.
- **Prämie** (`praemien`, eine je Aktion) entsteht, wenn das Team die Aktion auf „Abgeschlossen“ setzt und mindestens
  `EMPFEHLUNG_MIN_ARTIKEL` bestätigte Artikel verkauft wurden; Betrag `EMPFEHLUNG_PRAEMIE` wird eingefroren. Werbende Person
  und Team bekommen eine Mail. Geht der Status zurück auf „Bezahlt“, entfällt eine noch nicht ausgezahlte Prämie.
  Regeln: `praemieHindernis` in `src/lib/empfehlung.ts`.
- **Auszahlung** bar außerhalb der Website; unter `/admin/empfehlungen` (Rolle team) mit Datum und Art
  vermerken oder zurücknehmen. Beides steht im Protokoll.
- **Datenschutz:** Werbende ohne laufende Aktion und ohne offene Prämie werden nach `LOESCHFRIST_TAGE` ab der letzten
  Aktivität anonymisiert (Beträge bleiben); Auskunft und Löschung auf Anfrage finden sie über die E-Mail-Adresse.
- Betrag, Mindestmenge und Gruppentypen sind **Platzhalter**; die Teilnahmebedingungen auf `/empfehlen`
  (`src/app/(site)/empfehlen/page.tsx`) vor dem Start rechtlich prüfen lassen (u. a. steuerliche Behandlung der Prämien).

## Löschkonzept

- **Frist:** `LOESCHFRIST_TAGE` (Standard 90) nach „Abschließen“ oder „Stornieren“ einer Aktion (Zeitpunkt `abgeschlossen_am`; bei Aktionen,
  die vor dieser Version schon abgeschlossen waren, ab der Migration). Dann werden die Kontaktdaten und die Lieferadresse der Aktion geleert,
  Name und E-Mail aller Bestellenden durch „Anonymisiert“ ersetzt, Teilnehmende in „Teilnehmer 1…n“ umbenannt
  (Reihenfolge der Anmeldung), unbestätigte Bestellungen gelöscht und alle Links (Verwaltung, Bestellung, persönliche
  Links) ungültig und interne Notizen zur Aktion gelöscht. Mengen, Beträge und die Zuordnung zu den (umbenannten) Teilnehmenden bleiben für Statistik und
  Rechnung. Anonymisierte Aktionen lassen sich nicht wieder öffnen. Ein abweichender Rechnungsempfänger an der Aktion wird
  ebenfalls geleert; **gestellte Rechnungen bleiben unverändert** (gesetzliche Aufbewahrungspflicht, in der Regel 10 Jahre),
  auch bei Löschung auf Anfrage. Die Auskunft nennt ihre Nummern.
- **Werbende** (Empfehlungsprogramm): Name und E-Mail werden nach derselben Frist ab der letzten Aktivität geleert, sobald keine
  geworbene Aktion mehr läuft und keine Prämie offen ist.
- **Anfragen** (Frist ab der letzten Bearbeitung, eine spätere Wiedervorlage hält sie) und das **Mail-Protokoll** (`mail_log`, ohne Adressen) werden nach derselben Frist gelöscht,
  verfallene unbestätigte Bestellungen im selben Lauf.
- **Ausführung** (`src/server/loeschen.ts`):
  - täglich über `GET /api/cron/loeschen` mit Kopfzeile `Authorization: Bearer <CRON_SECRET>` (mind. 16 Zeichen; ohne
    `CRON_SECRET` lehnt die Route ab). Vercel: `vercel.json` (täglich 03:00 UTC), Vercel sendet das Geheimnis selbst.
    Coolify: Scheduled Task, z. B. `curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://www.eure-domain.de/api/cron/loeschen`.
  - sofort per Button „Löschfrist jetzt anwenden“ unter `/admin` (Bereich „Datenschutz“).
- **Auskunft und Löschung auf Anfrage** (`/admin`, Bereich „Datenschutz“): E-Mail-Adresse eingeben → Treffer als
  Kontaktperson, Bestellende und Kontaktanfragen (ohne Groß-/Kleinschreibung), Export als JSON (ohne geheime Schlüssel),
  „Löschen / anonymisieren“: Kontaktanfragen und unbestätigte Bestellungen werden gelöscht, bestätigte Bestellungen und
  Kontaktdaten anonymisiert. Ist die Person Kontaktperson einer laufenden Aktion, warnt die Seite vorher.
  Teilnehmende haben keine E-Mail-Adresse und sind darüber nicht auffindbar.
- Nicht erfasst: Mails im Postfach des Teams und beim Mail-Dienst sowie `postausgang/` – dort gelten eigene Fristen.
  Backups (`docs/betrieb.md`) werden nach 30 Tagen gelöscht; danach sind anonymisierte Daten auch dort weg.

## Betriebsmodus

Mit `NEXT_PUBLIC_PROTOTYP=false` und `DEMO_DATEN=false`: kein Prototyp-Band, keine Prototyp-Sätze auf Sammel-Link und
„Aktion starten“, keine Demo-Aktionen und kein Beispiel-Bestell-Link auf der Startseite, keine erfundenen Zitate auf den
Zielgruppenseiten, kein Platzhalter-Kasten unter „Über uns“, kein Demo-Reset. Stammen Daten noch aus einem früheren
Demo-Lauf, bekommen deren vorhersehbare Schlüssel (`demo-…`) beim Start zufällige neue.

`npm run pruefe:betrieb` baut die App im Betriebsmodus (eigener Ordner `.next-betrieb/`, Wegwerf-Datenbank im
Arbeitsspeicher), legt eine Aktion an und ruft alle öffentlichen Seiten ab. Kommt im HTML „Prototyp“, „Platzhalter“,
„Demo“, „Arbeitstitel“ oder „fiktiv“ vor, schlägt die Prüfung fehl – außer in den Rechtstexten. Produktseiten melden
Platzhalter aus `src/data/produkte.ts` nur als Hinweis (die Produktdaten sind laut Paket 07 noch Platzhalter).
Mit `npm run pruefe:betrieb -- --ohne-build` wird ein vorhandener Build wiederverwendet. Läuft auch in der CI.

## Datenbank

| Befehl | Zweck |
|---|---|
| `npm run db:generate` | Nach Änderungen an `src/server/schema.ts` eine neue Migration in `drizzle/` erzeugen |
| `npm run db:migrate` | Migrationen auf `DATABASE_URL` anwenden (läuft auch automatisch vor `next build`) |

Lokal (PGlite) werden Migrationen beim Start automatisch angewendet. `.daten/` löschen = lokale Datenbank zurücksetzen.

## Tests

| Befehl | Zweck |
|---|---|
| `npm test` | Alle Tests einmal ausführen (Vitest) |
| `npm run test:watch` | Tests bei jeder Änderung neu ausführen |
| `npm run test:e2e` | Browser-Tests mit Playwright: Kernablauf bis zur Rechnung, Barrierefreiheit (axe) und Tastaturbedienung, siehe „Design, Barrierefreiheit, Ladezeit“ |
| `npm run pruefe:ladezeit` | Lighthouse mobil und Zeit bis „bedienbar“ für den Sammel-Link |
| `npm run pruefe:livegang` | Listet, was bis zum Livegang noch offen ist: `[Platzhalter …]` in den Rechtstexten; mit `-- <Pfad zur .env.production>` zusätzlich Schalter, Domain, Mail und Rechnungsdaten (Werte werden nicht ausgegeben) |

Die Tests liegen in `tests/`: Berechnungen (`src/lib/berechnungen.ts`), Prüfung der Bestellpositionen,
Integrationstests für `src/server/repo.ts`, Datenbankregeln (Teilnehmende, Migrationen), Rate-Limits, Bot-Schutz, Sortiment (Pflichtangaben),
Löschkonzept (`tests/server/loeschen.test.ts`), Zahlen- und Datumsformat wie `Intl` (`tests/lib/format.test.ts`), Produktfotos und Symbolbild (`tests/components/produktBild.test.ts`), Rechnung und Zahlung (`tests/lib/rechnung.test.ts`,
`tests/server/rechnung.test.ts`, u. a. „Dashboard = Rechnung = offener Betrag“, lückenlose Nummern, Pflichtangaben im PDF), Einkauf und Packlisten (`tests/lib/einkauf.test.ts`, u. a. „Summe der
Einkaufsliste = Summe aller Packlisten“), Lieferadresse und Erinnerung (`tests/server/lieferadresse.test.ts`), Kennzahlen (`tests/lib/kennzahlen.test.ts`, `tests/server/kennzahlen.test.ts`, u. a. „Einkaufspreise nie in öffentlichen APIs“), Betrieb (`tests/server/betrieb.test.ts`: Health-Check auch bei getrennter Datenbank, Fehlerberichte ohne personenbezogene Daten, Mail-Protokoll, Staging; `tests/lib/bereinigen.test.ts`), Rechtstexte (`tests/lib/markdown.test.ts`), Empfehlungsprogramm (`tests/server/empfehlung.test.ts`), Anfragen (`tests/server/anfragen.test.ts`), Mailvorlagen (`tests/server/mailvorlagen.test.ts`) und Betriebsmodus
(`tests/server/betriebsmodus.test.ts` rendert die öffentlichen Seiten mit `NEXT_PUBLIC_PROTOTYP=false`).
Die Datenbank-Tests laufen gegen eine frische PGlite-Datenbank im Arbeitsspeicher
(`tests/hilfen/testDb.ts`) – `.daten/` und eine echte Datenbank werden nicht angefasst. Testdaten-Bausteine stehen in
`tests/hilfen/daten.ts`. Der Rate-Limit-Test startet zwei getrennte Node-Prozesse, die über
`@electric-sql/pglite-socket` dieselbe Test-Datenbank nutzen (braucht Node ≥ 22.18, lädt `src/server/zaehler.ts` direkt).

Bei jedem Push und Pull Request prüft GitHub Actions (`.github/workflows/ci.yml`) `npm run typecheck`, `npm test`,
`npm run build` und `npm run pruefe:betrieb` – ohne Zugriff auf eine externe Datenbank. Ein zweiter Job
(`barrierefreiheit`) führt `npm run test:e2e` aus, ein dritter (`backup`) prüft Backup und Wiederherstellung mit
`scripts/backup-pruefen.sh` gegen einen Postgres-16-Dienst in der CI.

## Design, Barrierefreiheit, Ladezeit

Leitfaden mit Tokens, Bausteinen und Regeln: [`docs/design.md`](docs/design.md). Kurz: Farben, Radien und Schriftgrößen nur
über die Tokens in `src/app/globals.css`, Bausteine aus `src/components/ui/` (Button, Feld, Karte, `Tabelle`, `Hinweis`,
`Dialog`, Badge, Lade-/Leer-/Fehlerzustand).

**Barrierefreiheit (WCAG 2.1 AA)** – `npm run test:e2e` (Playwright + `@axe-core/playwright`, `tests/e2e/`):

- baut die App im Betriebsmodus in `.next-e2e/` und startet sie gegen eine Wegwerf-Datenbank (`scripts/e2e-server.mjs`),
  legt eine Aktion, eine teilnehmende Person und eine Bestellung an (Bestätigungslink aus `postausgang/`);
- prüft mit axe (Regeln WCAG 2.0/2.1 A und AA) am Handy (Pixel 7) und am Desktop: Sammel-Link (Auswahl, Formular,
  Formularfehler, Bestätigung), Bestellung bestätigen und ändern, Mitmachen, Aktion anlegen (mit Fehlern), alle Bereiche
  des Dashboards inklusive Haustür-Erfassung, Produktseite. **Schwere Verstöße („serious“, „critical“) lassen den Test
  scheitern**, leichtere werden ausgegeben;
- prüft außerdem Tastaturbedienung mit sichtbarem Fokus, Fehlermeldungen per `aria-describedby` und dass der Sammel-Link
  seinen Inhalt schon im HTML mitbringt.

**Kernablauf** – ebenfalls in `npm run test:e2e` (`tests/e2e/kernablauf.spec.ts`, nur im Projekt „desktop“, etwa 20 Sekunden):
Aktion über `/aktion-starten` anlegen, über `/mitmachen/CODE` eintragen, über den persönlichen Link bestellen und per Mail
bestätigen, eine Haustür-Bestellung im Dashboard eintragen, dann im internen Bereich Bestellschluss, „eingekauft“,
„geliefert“, Rechnung erstellen und stellen. Artikel, Umsatz, Gruppenanteil und Rechnungsbetrag rechnet der Test selbst aus
den Katalogpreisen und vergleicht sie mit Dashboard und Rechnung; weicht eine Summe um einen Cent ab, scheitert er.
Dafür setzt `scripts/e2e-server.mjs` einen Test-Admin (`team@example.org`, Anmeldelink aus `postausgang/`) und
Rechnungs-Absenderdaten und bietet auf Port+1 (nur 127.0.0.1) die Testhilfe `POST /bestellschluss?code=CODE`, die den
Bestellschluss in die Vergangenheit legt. Beides gibt es nur im Testserver, nicht im Betrieb.

Einmalig den Testbrowser holen: `npx playwright install chromium` (bringt auch die Headless Shell mit). Mit `E2E_OHNE_BUILD=1 npm run test:e2e` wird ein vorhandener Build
wiederverwendet.

**Ladezeit des Sammel-Links** – `npm run pruefe:ladezeit` (Lighthouse 12 mobil per `npx`, Median aus drei Läufen, sowie
Zeit bis die Mengen-Knöpfe reagieren, mit 4× gedrosselter CPU). Gemessen am 11.10.2026 lokal (`next start`, Windows 11):

| Browser | Lighthouse Performance | Barrierefreiheit | FCP | LCP | TBT | CLS | bedienbar bei 4G | bedienbar bei Slow 4G |
|---|---|---|---|---|---|---|---|---|
| Chrome Headless Shell | **97** | **100** | 1,4 s | 2,4 s | 71 ms | 0,003 | **1,2 s** | **1,8 s** |
| Chromium (headless) | 82 | 100 | 1,4 s | 3,2 s | 409 ms | 0,003 | 1,3 s | 2,1 s |

- Lighthouse „simuliert“ ein langsames Handy aus einem schnellen lokalen Lauf; je nach Browser-Build schwanken die Werte
  deutlich (oben gleiche Seite, gleicher Build). Lokal liefert `next start` außerdem über HTTP/1.1 ohne CDN – Slow 4G
  kostet dadurch mehrere zusätzliche Roundtrips. **Verbindlich ist die Messung auf Staging** mit PageSpeed Insights
  (https://pagespeed.web.dev, „Mobil“) für einen echten Sammel-Link; Ziel: Performance und Barrierefreiheit ≥ 90.
- Was die Seite schnell macht: Daten kommen vom Server mit (kein zweiter Abruf, keine Suspense-Grenze), Schriften lokal
  über `next/font/local` mit größenangepasster Ersatzschrift (kein Springen, CLS ≈ 0), Fortschrittsbalken über `transform`,
  „Weitersagen“-Box erst nach dem Bestellen nachgeladen, keine Vorab-Abrufe anderer Seiten, Zahlen- und Datumsformat ohne
  `Intl`-Aufbau beim Laden, Bilder über `next/image`.
- Unterstützte Browser (`browserslist` in `package.json`): Chrome/Edge ab 111, Firefox ab 128, Safari/iOS ab 16.4 – so
  viel braucht Tailwind 4 ohnehin; älteres JavaScript wird dadurch nicht mehr mitgeliefert.

## Produkt ergänzen, ändern, aus dem Katalog nehmen

Das Sortiment steht in `src/data/produkte.ts` (eine Admin-Produktverwaltung gibt es nicht). Jede Aktion bietet immer alle
Produkte im Katalog. Die Angaben des aktuellen Sortiments stammen von den Lieferanten; nur das ausgelaufene Demo-Sortiment hat noch
**Platzhalter** („Platzhalter GmbH“, Texte mit „Platzhalter:“).

**Ergänzen:** einen Eintrag in `PRODUKTE` kopieren und anpassen. Welche Angaben Pflicht sind, hängt von `warenart` ab:

| `warenart` | zusätzliche Pflichtfelder |
|---|---|
| `lebensmittel` | `grundpreis`, `zutaten`, `allergene` (ohne Allergene: „Keine“) |
| `kosmetik` | `grundpreis`, `inhaltsstoffe` |
| `textil` | `material`, `pflege` |
| `kerze`, `flasche` | `sicherheitshinweise` |
| `sonstiges` | – |

Immer Pflicht: `id` (eindeutig, steht in URLs und Bestellungen), `name`, `kurzbeschreibung`, `beschreibung`, `herkunft`,
`inhalt`, `vk` > `gruppenanteil` > 0, `mwstSatz` (7 oder 19), `hersteller` mit Name und Anschrift.

```ts
{
  id: "apfelchips",
  name: "Apfelchips, 3 Tüten",
  kurzbeschreibung: "Knusprige Apfelchips ohne Zuckerzusatz.",
  beschreibung: "Drei Tüten getrocknete Apfelringe aus Streuobst …",
  vk: 11.9,
  gruppenanteil: 5.0,
  kategorie: "Küche", // für den Katalogfilter
  farbe: "#B5452F", // Platzhalterbild, solange es kein Foto gibt
  icon: "gewuerz",
  vereinsedition: false,
  herkunft: "getrocknet am Bodensee",
  warenart: "lebensmittel",
  inhalt: "3 Tüten à 40 g",
  grundpreis: { menge: 120, einheit: "g" }, // ergibt 99,17 € / kg; alternativ { text: "…" }
  mwstSatz: 7,
  hersteller: { name: "Obsthof Muster GmbH", anschrift: "Seestraße 1, 88000 Musterort" },
  zutaten: "Äpfel",
  allergene: "Keine",
  bilder: ["/produkte/apfelchips-1.jpg"], // optional, Datei unter public/produkte/
},
```

Der Grundpreis (je kg bzw. l) wird aus `grundpreis.menge` und `vk` berechnet und auf Produktseite, Katalog und
Bestellauswahl angezeigt. Die Produktseite zeigt alle Angaben im Abschnitt „Produktdetails“.

**Produktfotos:** Dateien nach `public/produkte/` legen und in `bilder` eintragen, das erste Foto ist das Hauptbild
(Katalog, Bestellauswahl), alle zusammen bilden die Galerie auf der Produktseite. Ohne `bilder` zeigt die Seite weiter das
Symbolbild aus `farbe` und `icon`.

- Format **JPG** (Fotos) oder **WebP**; PNG nur für Grafiken mit Transparenz, AVIF geht auch. Andere Formate lehnt die
  Sortimentsprüfung ab.
- Seitenverhältnis **4 : 3 quer**, mindestens **1200 × 900 px** (besser 1600 × 1200), Motiv mittig – Bilder werden ohne
  Verzerrung auf 4 : 3 zugeschnitten.
- Höchstens etwa **500 KB** je Datei (JPG Qualität 80–85 reicht). `next/image` erzeugt daraus automatisch kleinere
  WebP/AVIF-Varianten für Handy und Vorschaubilder.
- Dateiname klein und ohne Umlaute, z. B. `honig-1.jpg`, `honig-2.jpg`. Der Alternativtext entsteht aus dem
  Produktnamen („Regionaler Honig, 2 Gläser, Foto 2 von 3“).

**Ändern:** Felder direkt anpassen. Die `id` nie ändern – bestehende Bestellungen verweisen darauf.

**Preise ändern** (`vk`, `gruppenanteil`, `mwstSatz`): gilt ab sofort nur für **neue** Bestellungen. Jede Bestellposition
speichert beim Bestellen ihren Preis (Preis-Snapshot, `positionsPreis` in `src/lib/berechnungen.ts`); Summen bestehender
Bestellungen, Dashboard, Übergabe, Mails und der Rechnungsentwurf bleiben gleich. Ändert jemand eine bestehende Bestellung,
behalten Produkte, die schon darin waren, ihren alten Preis (auch bei neuer Menge); neu hinzugefügte Produkte kosten den
neuen Preis. Gibt es in einer Aktion beide Preise, stehen sie auf der Rechnung in getrennten Zeilen. Gedruckte Bestellzettel
einer laufenden Aktion zeigen weiter den alten Preis – bei Haustür-Bestellungen gilt der Preis zum Zeitpunkt der Erfassung.
Bestellungen aus der Zeit vor dem Snapshot bekommen beim ersten Start einmalig die damaligen Katalogwerte (`preiseEinfrieren`
in `src/server/seed.ts`).

**Aus dem Katalog nehmen:** `imKatalog: false` setzen, **nie löschen**. Das Produkt verschwindet aus Katalog, Startseite,
Rechner und allen Bestellauswahlen und lässt sich nicht mehr neu bestellen. Bestehende Bestellungen zeigen und berechnen es
weiter; dort lässt sich die Menge nur noch senken.

**Sorten (Varianten):** Mehrere Produkte mit demselben `variantengruppe` (z. B. `"honig-200"`) und eigener `variante`
(„Waldhonig“) erscheinen auf der Website als **ein** Produkt mit Sorten-Auswahl: eine Karte im Katalog („ab …“), ein
Dropdown in Sammel-Link, „Bestellung ändern“ und Dashboard, Sorten-Links auf der Produktseite. Name und Kurztext der Karte
stehen in `VARIANTENGRUPPEN`. Jede Sorte bleibt ein eigenes Produkt mit eigener `id`, eigenem Preis und eigenem
Einkaufspreis in `src/server/kalkulation.ts` – Packliste, Rechnung und Einkauf zeigen also die genaue Sorte. Der
Bestellzettel listet alle Sorten einzeln.

**Nur über die Kontaktperson:** `nurKontaktperson: true` (derzeit die Badeschlappen). Das Produkt steht im Katalog, lässt
sich aber nur im Dashboard (Haustür-Erfassung, Bestellung bearbeiten) eintragen – nicht über Sammel-Link, „Bestellung
ändern“ oder den Bestellzettel. Solche Produkte stehen in `SORTIMENT` ganz hinten, damit die Nummern auf dem Bestellzettel
zur Haustür-Erfassung passen.

**Prüfen:** `npm test` (und damit CI) scheitert, sobald eine Pflichtangabe fehlt, Preise oder MwSt.-Satz ungültig sind,
eine ID doppelt ist oder ein angegebenes Bild nicht unter `public/` liegt (`tests/data/produkte.test.ts`). Fehlende
Pflichtangaben stoppen zusätzlich `npm run dev` und `npm run build` mit einer Liste der Fehler
(Regeln in `src/data/produktPruefung.ts`).

## Konfiguration

| Variable | Zweck |
|---|---|
| `DATABASE_URL` | Postgres-Verbindung. Leer = lokale Datenbank in `.daten/` |
| `ADMIN_ERSTE_EMAIL` | Erstes Admin-Konto für `/admin`, wird nur angelegt, solange es noch kein Konto gibt (siehe „Interner Bereich“) |
| `BESTELL_MAIL_AN`, `SMTP_*`, `MAIL_ABSENDER` | E-Mails (Team, Kontaktpersonen). Ohne SMTP → `postausgang/` |
| `NEXT_PUBLIC_SITE_URL` | Öffentliche Adresse (Links in Mails, Sitemap) |
| `NEXT_PUBLIC_PROTOTYP` | `true` = Prototyp-Hinweise; `false` = echter Betrieb |
| `NEXT_PUBLIC_INDEXIERUNG` | `true` = Google darf indexieren |
| `DEMO_DATEN` | `true` = Demo-Aktionen anlegen und „Demo zurücksetzen“ im Admin erlauben – im Betrieb `false` |
| `DB_POOL_MAX` | Max. gleichzeitige DB-Verbindungen pro Server-Instanz (Standard 5) |
| `LOESCHFRIST_TAGE` | Tage nach „Abschließen“/„Stornieren“ bis zur Anonymisierung; auch Frist für Kontaktanfragen (Standard 90). Steht in der Datenschutzerklärung – nach Änderung neu deployen |
| `CRON_SECRET` | Geheimnis für `/api/cron/loeschen` und `/api/cron/erinnerungen` (mind. 16 Zeichen) |
| `RECHNUNG_ABSENDER_NAME`, `RECHNUNG_ABSENDER_ANSCHRIFT` | Absender auf der Rechnung; Anschrift als „Straße 1, 12345 Ort“ (Standard Name: Markenname) |
| `RECHNUNG_ABSENDER_EMAIL`, `RECHNUNG_ABSENDER_TELEFON` | Optional, im Kopf und Fuß der Rechnung |
| `RECHNUNG_STEUERNUMMER`, `RECHNUNG_UST_ID` | Mindestens eins von beiden (§ 14 UStG) |
| `RECHNUNG_KONTOINHABER`, `RECHNUNG_IBAN`, `RECHNUNG_BIC`, `RECHNUNG_BANK` | Bankverbindung für Rechnung und Dashboard (IBAN Pflicht) |
| `RECHNUNG_ZAHLUNGSZIEL_TAGE` | Zahlungsziel in Tagen (Standard 14) |
| `RECHNUNG_NUMMER_FORMAT` | Nummernformat mit `{NR}` und optional `{JAHR}` (Standard `SW-{JAHR}-{NR}`). Nur vor der ersten Rechnung eines Jahres ändern |
| `RECHNUNG_KLEINUNTERNEHMER` | `true` = Kleinunternehmerregelung (§ 19 UStG): keine Steuer ausweisen, Pflichthinweis drucken |
| `UMGEBUNG` | `lokal` (Standard), `staging` oder `produktion` – siehe „Staging“ und `docs/betrieb.md` |
| `STAGING_MAIL_AN` | Nur Staging: alle Mails gehen an diese Adresse |
| `FEHLER_DSN` | Fehlerberichte an einen Sentry-kompatiblen Dienst in der EU (leer = aus) |
| `FEHLERBERICHTE` | `aus` = Fehlerberichte trotz DSN abschalten |
| `VERCEL_GIT_COMMIT_SHA`, `SOURCE_COMMIT`, `GIT_COMMIT` | Commit für Version in `/api/health` (Vercel bzw. Coolify setzen ihn selbst) |
| `IP_KOPFZEILE` | Optional: Kopfzeile mit der Client-IP, wenn der Hoster eine eigene setzt (z. B. `cf-connecting-ip`). Siehe unten |

`.env.local`, `.daten/` und `postausgang/` sind in `.gitignore` – nicht einchecken, nicht weitergeben.

## Wo was liegt

| Was | Datei |
|---|---|
| Datenbankschema, Verbindung, Startdaten | `src/server/schema.ts`, `src/server/db.ts`, `src/server/seed.ts` |
| Datenzugriff (Lesen/Schreiben, Regeln) | `src/server/repo.ts` |
| API-Routen | `src/app/api/` (öffentlich: `s/`, `bestellung/`, `oeffentlich`, `kontakt`, `verwaltungslink`; Gruppe: `aktionen/`; intern: `admin/`) |
| E-Mails: Versand, Vorlagen, Layout | `src/server/mail.ts` (Versand, Staging, Mail-Protokoll), `src/server/mailvorlagen.ts` (alle Vorlagen), `src/server/mailLayout.ts` (gemeinsamer Rahmen und Bausteine) |
| Alle abgeleiteten Zahlen (Erlös, Provision, Kampagnenweg, Rechner) | `src/lib/berechnungen.ts` |
| Markenname, Geschäftsannahmen, Prototyp-Schalter, Text des Bestell-Buttons (`BESTELL_BUTTON`) | `src/lib/brand.ts` |
| Produkte, Demo-Daten, Kampagnenweg-Vorlage | `src/data/` |
| Admin-Schutz, Konten, Rollen, Protokoll | `src/middleware.ts`, `src/lib/adminAuth.ts`, `src/server/adminKonten.ts`, `src/data/admin.ts`, `adminPruefen` in `src/server/http.ts` |
| Rechtstexte (Markdown) | `src/content/recht/` |
| Löschkonzept, Auskunft | `src/server/loeschen.ts`, `src/app/api/cron/loeschen/`, `src/app/api/admin/loeschen/`, `src/app/api/admin/auskunft/` |
| Rechnung, Zahlungen, PDF, offene Beträge | `rechnungFuerAktion` in `src/lib/berechnungen.ts`, `src/server/rechnungen.ts`, `src/server/rechnungPdf.ts`, `src/data/rechnung.ts`, `src/app/admin/(bereich)/aktionen/[code]/AbrechnungKarte.tsx`, `src/app/admin/(bereich)/abrechnung/`, `src/app/(site)/aktion/[code]/Abrechnung.tsx` |
| Übergabeliste (Dashboard, Druck, Teilnehmende) | `uebergabeliste` in `src/lib/berechnungen.ts`, `src/app/(site)/aktion/[code]/Uebergabe.tsx`, `src/app/uebergabe/[code]/`, `src/app/s/[code]/uebergabe/`, `src/app/api/aktionen/[code]/uebergabe/`, `src/app/api/s/[code]/uebergabe/` |
| Start-Assistent, Textvorlagen, Druckmaterial | `src/lib/startAssistent.ts`, `src/lib/vorlagen.ts`, `src/lib/qr.ts`, `src/components/QrCode.tsx`, `src/app/(site)/aktion/[code]/StartAssistent.tsx`, `src/app/(site)/aktion/[code]/Materialien.tsx`, `src/app/druck/[code]/`, `src/app/api/aktionen/[code]/start/` |
| Kennzahlen, Deckungsbeitrag, Kalkulationsannahmen | `src/lib/kennzahlen.ts`, `src/server/kalkulation.ts`, `src/app/api/admin/kennzahlen/`, `src/app/admin/(bereich)/kennzahlen/`, `kennzahlenAlsCsv` in `src/lib/csv.ts` |
| Betrieb: Health-Check, Logging, Fehlerberichte, Mail-Protokoll, Staging, Backups | `src/app/api/health/`, `src/server/log.ts`, `src/server/fehlerbericht.ts`, `src/lib/bereinigen.ts`, `src/instrumentation.ts`, `src/components/FehlerMelder.tsx`, `src/app/api/fehler/`, `src/server/betrieb.ts`, `src/app/admin/(bereich)/betrieb/`, `src/lib/umgebung.ts`, `scripts/backup.sh`, `scripts/wiederherstellen.sh`, `docs/betrieb.md` |
| Raspberry Pi: Ausrollen, Einrichtung, Crons | `.github/workflows/deploy-staging.yml`, `.github/workflows/deploy-produktion.yml`, `scripts/deploy-pi.sh`, `scripts/pi/` |
| Designsystem: Tokens, Bausteine, Schriften | `src/app/globals.css`, `src/components/ui/`, `src/app/schriften.ts`, `docs/design.md` |
| Produktbilder und Galerie | `src/components/ProduktBild.tsx`, `src/components/ProduktGalerie.tsx`, `public/produkte/` |
| Browser-Tests, Ladezeit-Messung | `playwright.config.ts`, `tests/e2e/`, `scripts/e2e-server.mjs`, `scripts/ladezeit-messen.mjs` |
| Anfragen (Kontakt, Rückruf, Musterpaket, Hersteller & Partner) | `src/lib/anfragen.ts`, `src/server/anfragen.ts`, `src/app/api/anfragen/`, `src/app/api/admin/anfragen/`, `src/app/(site)/kontakt/`, `src/app/(site)/partner/`, `src/app/admin/(bereich)/anfragen/` |
| Empfehlungsprogramm (Werbeprämie) | `src/lib/empfehlung.ts`, `src/server/empfehlungen.ts`, Prämie beim Abschluss in `statusSetzen` (`src/server/repo.ts`), `src/app/(site)/empfehlen/`, `src/app/api/empfehlen/`, `src/app/api/admin/empfehlungen/`, `src/app/admin/(bereich)/empfehlungen/` |
| Einkauf, Packliste, Etiketten, Lieferadresse | `src/app/admin/(bereich)/einkauf/`, `src/app/admin/(bereich)/aktionen/[code]/packliste/`, `src/lib/lieferadresse.ts`, `src/app/api/cron/erinnerungen/`, Druck-CSS in `src/app/globals.css` |

## Sicherheit und Datenschutz

- Öffentliche Seiten (Sammel-Link, Mitmachen) zeigen nur Summen und die Zahl der Teilnehmenden – nie Bestellerdaten,
  Teilnehmer-IDs oder -Schlüssel. Nur wer einen persönlichen Link hat, sieht den Namen dieser einen Person, gekürzt auf
  „Vorname N.“ (auch bei älteren Einträgen mit vollem Nachnamen). Keine Teilnehmernamen in Seitentiteln, Vorschaubildern
  oder Sitemap.
- Der Sammel-Link zeigt vor dem Bestellen: bei wem bestellt wird, Bezahlung bei Übergabe (nicht online), Übergabe durch
  die Gruppe; am Button Links zu Datenschutz und `/hinweise-bestellende`.
- Jede Bestellung hat einen eigenen zufälligen Zugriffsschlüssel (18 Byte); er steht nur in der Mail an die bestellende
  Person und wird nie an Dashboard oder Admin ausgegeben. Die Seite `/bestellung/…` zeigt nur diese eine Bestellung
  (ohne E-Mail-Adresse); bestätigt wird per Knopf, damit Link-Vorschauen von Mailprogrammen nichts auslösen.
- Logs (JSON) und Fehlerberichte enthalten keine personenbezogenen Daten: Texte laufen durch `bereinigen()`, gesendet
  werden nur Typ, Meldung, Stack, Routen-Muster und Anfrage-ID (Details in `docs/betrieb.md`).
- Dashboard nur mit Verwaltungslink (zufälliger Schlüssel) oder Admin-Sitzung; Admin-APIs prüfen Sitzung und Rolle
  (`adminPruefen`). Ändern im Dashboard über die Admin-Sitzung (ohne Verwaltungslink) braucht mindestens die Rolle „Team“.
  Anmeldelinks und Sitzungsschlüssel stehen nur als SHA-256-Hash in der Datenbank.
  Der Verwaltungslink lässt sich erneuern (Dashboard oder `/aktion/link-anfordern`); danach gilt nur noch der neue.
  Alternativ Aktionscode + Passwort (`/aktion/anmelden`), das Passwort nur als scrypt-Hash; Anonymisieren löscht es.
  Hinweis Demo: Nach dem Erneuern funktioniert der Demo-Link `?k=demo-…` der betroffenen Aktion nicht mehr.
- Rate-Limits für Bestellungen, Anmeldungen, Aktion anlegen, Kontakt und Login. Die Zähler liegen in der Datenbank
  (Tabelle `rate_limits`), gelten also auch bei mehreren Server-Instanzen; lokal genauso in PGlite.
- Client-IP für die Rate-Limits (`clientIp` in `src/lib/rateLimit.ts`):
  1. Ist `IP_KOPFZEILE` gesetzt, zählt nur diese Kopfzeile.
  2. Auf Vercel (`VERCEL` ist dort automatisch gesetzt): `x-vercel-forwarded-for`, sonst der erste Eintrag von
     `x-forwarded-for` – Vercel überschreibt diese Kopfzeilen, Browser können sie nicht fälschen.
  3. Sonst (z. B. Coolify/eigener Proxy): der **letzte** Eintrag von `x-forwarded-for` (vom eigenen Proxy angehängt),
     danach `x-real-ip`. Vorne stehende Einträge kann der Browser frei setzen und werden deshalb ignoriert.
  4. Ohne Proxy (lokal): alle Anfragen zählen als „lokal“.
- Bot-Schutz ohne Dienste Dritter auf Sammel-Link-Bestellung, Mitmachen, Kontakt, Aktion anlegen und Link anfordern
  (`src/lib/botSchutz.ts`): unsichtbares Honigtopf-Feld – ist es ausgefüllt, antwortet der Server wie bei Erfolg,
  speichert und mailt aber nichts – plus Mindest-Ausfüllzeit (im Browser gemessen); zu schnelles Absenden wird mit einer
  Meldung abgelehnt und klappt beim zweiten Versuch.
- Datenbankregeln: Teilnehmername eindeutig je Aktion (ohne Groß-/Kleinschreibung), Höchstzahl und zusammenhängende
  Schreibvorgänge in Transaktionen mit Sperre auf der Aktion.
- Vor dem echten Start: Rechtstexte in `src/content/recht/` von einer fachkundigen Stelle schreiben bzw. prüfen lassen,
  AVV mit Hoster und Mail-Anbieter abschließen, `CRON_SECRET` setzen.

## Offene Fragen fürs Team

1. **Trägt die Kalkulation?** Siehe `Kalkulation-Produkte.xlsx` – Kampagnenkosten kommen obendrauf.
2. **Wer macht den Vertrieb?** Das Geschäft entscheidet sich an mehreren hundert Telefonaten pro Jahr.
3. **Woher kommt das Kapital** für den ersten Wareneinkauf?
