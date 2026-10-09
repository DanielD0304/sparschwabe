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

1. **Aktion anlegen** (`/aktion-starten`) – Gruppe, Ziel, Kontaktperson. Pflicht: „Ich bin volljährig und Kontaktperson
   dieser Aktion“, bei Schulklasse und Abschlussjahrgang zusätzlich „Die Schulleitung ist informiert und einverstanden“
   (beides mit Zeitstempel an der Aktion gespeichert; ohne lehnt der Server ab). Die Kontaktperson bekommt per Mail:
   - den **Verwaltungslink** `/aktion/CODE?k=…` (Dashboard, nur für sie – wer ihn hat, sieht alle Bestellungen),
   - den **Mitmachen-Link** `/mitmachen/CODE` für alle Teilnehmenden.
2. **Teilnehmende tragen sich selbst ein** – Vorname und Initial (der Server kürzt auf „Lena M.“), persönlichen
   Bestell-Link `/s/CODE?t=<Schlüssel>` bekommen. Der Schlüssel ist zufällig je Person; nur darüber ordnet der Sammel-Link
   Bestellungen zu. Alte Links mit Teilnehmer-ID (`?t=t_…`) leiten auf den neuen Link um, solange die Aktion läuft.
   Bestellungen über den allgemeinen Sammel-Link (oder mit unbekanntem Schlüssel) zählen „direkt“; die Kontaktperson
   kann sie im Dashboard einer Person zuordnen.
3. **3 Wochen Bestellungen sammeln** – Verwandte bestellen über die persönlichen Links oder den allgemeinen
   Sammel-Link `/s/CODE`; Haustür-Bestellungen trägt die Kontaktperson im Dashboard ein.
   - **Sammel-Link-Bestellungen** werden zunächst „unbestätigt“ gespeichert. Die bestellende Person bekommt eine Mail mit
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
     3 neue Links pro Stunde je Aktion.
4. **Bestellschluss → wir liefern** genau das Bestellte in einer Lieferung an die Kontaktperson, pro Person vorsortiert
   (Packliste im Dashboard). **Versand übernehmen wir.**
5. **Verteilen, bar kassieren, abrechnen** – 5 € pro Artikel behält die Gruppe, den Rest überweist sie uns.
6. **Admin „Abschließen“** (`/admin`), sobald geliefert und abgerechnet ist – danach keine Bestellungen/Wahlen mehr.

Kampagnenweg (wie im Finanzplan): drei Spuren, Stufen 10–130 Artikel, Ziel 140 (50 € in die Abikasse); Wahl im
Dashboard, Bearbeitung und Budgetprüfung unter `/admin/kampagnen`.

## Hosting (Empfehlung)

**Für den Start: Vercel Pro + Neon (beide in Frankfurt).** Kein Server zu pflegen, Deploy per Git-Push.

1. Neon-Projekt anlegen, Region **Frankfurt (aws-eu-central-1)**, Verbindungs-URL kopieren (`…?sslmode=require`).
2. Repository bei Vercel importieren; Funktions-Region **Frankfurt (fra1)** einstellen.
3. Umgebungsvariablen aus `.env.example` bei Vercel eintragen – mindestens `DATABASE_URL`, `ADMIN_PASSWORT`,
   `ADMIN_SECRET`, `NEXT_PUBLIC_SITE_URL`, SMTP-Daten, `BESTELL_MAIL_AN`; `DEMO_DATEN=false`.
4. Deploy. `npm run build` spielt vorher automatisch die Datenbank-Migrationen ein (`scripts/migrate.mjs`).
5. Eigene Domain verbinden, dann `NEXT_PUBLIC_SITE_URL` anpassen und neu deployen.

Wichtig bei Vercel (Serverless): **Ohne `DATABASE_URL` und ohne SMTP funktioniert es dort nicht** – die lokale
Datenbank und der Ordner `postausgang/` brauchen ein beschreibbares Dateisystem.

**Günstige Alternative: Hetzner Cloud (CX23) + Coolify** – ein Server in Deutschland für App und Postgres. Deutlich
billiger, aber jemand im Team muss Updates und Backups betreuen. Build-Befehl `npm run build`, Start `npm start`.

`NEXT_PUBLIC_*`-Variablen werden beim Build eingebaut – nach Änderung neu deployen.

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

Die Tests liegen in `tests/`: Berechnungen (`src/lib/berechnungen.ts`), Prüfung der Bestellpositionen,
Integrationstests für `src/server/repo.ts`, Datenbankregeln (Teilnehmende, Migrationen), Rate-Limits, Bot-Schutz und Sortiment (Pflichtangaben).
Die Datenbank-Tests laufen gegen eine frische PGlite-Datenbank im Arbeitsspeicher
(`tests/hilfen/testDb.ts`) – `.daten/` und eine echte Datenbank werden nicht angefasst. Testdaten-Bausteine stehen in
`tests/hilfen/daten.ts`. Der Rate-Limit-Test startet zwei getrennte Node-Prozesse, die über
`@electric-sql/pglite-socket` dieselbe Test-Datenbank nutzen (braucht Node ≥ 22.18, lädt `src/server/zaehler.ts` direkt).

Bei jedem Push und Pull Request prüft GitHub Actions (`.github/workflows/ci.yml`) `npm run typecheck`, `npm test` und
`npm run build` – ohne `DATABASE_URL`, also ohne Zugriff auf eine externe Datenbank.

## Produkt ergänzen, ändern, aus dem Katalog nehmen

Das Sortiment steht in `src/data/produkte.ts` (eine Admin-Produktverwaltung gibt es nicht). Jede Aktion bietet immer alle
Produkte im Katalog. Die derzeitigen Pflichtangaben sind **Platzhalter** („Platzhalter GmbH“, Texte mit „Platzhalter:“) und
müssen vor dem Start ersetzt werden.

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

**Ändern:** Felder direkt anpassen. Die `id` nie ändern – bestehende Bestellungen verweisen darauf.

**Aus dem Katalog nehmen:** `imKatalog: false` setzen, **nie löschen**. Das Produkt verschwindet aus Katalog, Startseite,
Rechner und allen Bestellauswahlen und lässt sich nicht mehr neu bestellen. Bestehende Bestellungen zeigen und berechnen es
weiter; dort lässt sich die Menge nur noch senken.

**Prüfen:** `npm test` (und damit CI) scheitert, sobald eine Pflichtangabe fehlt, Preise oder MwSt.-Satz ungültig sind,
eine ID doppelt ist oder ein angegebenes Bild nicht unter `public/` liegt (`tests/data/produkte.test.ts`). Fehlende
Pflichtangaben stoppen zusätzlich `npm run dev` und `npm run build` mit einer Liste der Fehler
(Regeln in `src/data/produktPruefung.ts`).

## Konfiguration

| Variable | Zweck |
|---|---|
| `DATABASE_URL` | Postgres-Verbindung. Leer = lokale Datenbank in `.daten/` |
| `ADMIN_PASSWORT`, `ADMIN_SECRET` | Interner Bereich `/admin` |
| `BESTELL_MAIL_AN`, `SMTP_*`, `MAIL_ABSENDER` | E-Mails (Team, Kontaktpersonen). Ohne SMTP → `postausgang/` |
| `NEXT_PUBLIC_SITE_URL` | Öffentliche Adresse (Links in Mails, Sitemap) |
| `NEXT_PUBLIC_PROTOTYP` | `true` = Prototyp-Hinweise; `false` = echter Betrieb |
| `NEXT_PUBLIC_INDEXIERUNG` | `true` = Google darf indexieren |
| `DEMO_DATEN` | `true` = Demo-Aktionen anlegen und „Demo zurücksetzen“ im Admin erlauben – im Betrieb `false` |
| `DB_POOL_MAX` | Max. gleichzeitige DB-Verbindungen pro Server-Instanz (Standard 5) |
| `IP_KOPFZEILE` | Optional: Kopfzeile mit der Client-IP, wenn der Hoster eine eigene setzt (z. B. `cf-connecting-ip`). Siehe unten |

`.env.local`, `.daten/` und `postausgang/` sind in `.gitignore` – nicht einchecken, nicht weitergeben.

## Wo was liegt

| Was | Datei |
|---|---|
| Datenbankschema, Verbindung, Startdaten | `src/server/schema.ts`, `src/server/db.ts`, `src/server/seed.ts` |
| Datenzugriff (Lesen/Schreiben, Regeln) | `src/server/repo.ts` |
| API-Routen | `src/app/api/` (öffentlich: `s/`, `bestellung/`, `oeffentlich`, `kontakt`, `verwaltungslink`; Gruppe: `aktionen/`; intern: `admin/`) |
| E-Mails | `src/server/mail.ts` |
| Alle abgeleiteten Zahlen (Erlös, Provision, Kampagnenweg, Rechner) | `src/lib/berechnungen.ts` |
| Markenname, Geschäftsannahmen, Prototyp-Schalter, Text des Bestell-Buttons (`BESTELL_BUTTON`) | `src/lib/brand.ts` |
| Produkte, Demo-Daten, Kampagnenweg-Vorlage | `src/data/` |
| Admin-Schutz | `src/middleware.ts`, `src/lib/adminAuth.ts` |

## Sicherheit und Datenschutz (Stand Prototyp)

- Öffentliche Seiten (Sammel-Link, Mitmachen) zeigen nur Summen und die Zahl der Teilnehmenden – nie Bestellerdaten,
  Teilnehmer-IDs oder -Schlüssel. Nur wer einen persönlichen Link hat, sieht den Namen dieser einen Person, gekürzt auf
  „Vorname N.“ (auch bei älteren Einträgen mit vollem Nachnamen). Keine Teilnehmernamen in Seitentiteln, Vorschaubildern
  oder Sitemap.
- Der Sammel-Link zeigt vor dem Bestellen: bei wem bestellt wird, Bezahlung bei Übergabe (nicht online), Übergabe durch
  die Gruppe; am Button Links zu Datenschutz und `/hinweise-bestellende` (Platzhalter bis Paket 08).
- Jede Bestellung hat einen eigenen zufälligen Zugriffsschlüssel (18 Byte); er steht nur in der Mail an die bestellende
  Person und wird nie an Dashboard oder Admin ausgegeben. Die Seite `/bestellung/…` zeigt nur diese eine Bestellung
  (ohne E-Mail-Adresse); bestätigt wird per Knopf, damit Link-Vorschauen von Mailprogrammen nichts auslösen.
- Dashboard nur mit Verwaltungslink (zufälliger Schlüssel) oder Admin-Sitzung; Admin-APIs prüfen die Sitzung.
  Der Verwaltungslink lässt sich erneuern (Dashboard oder `/aktion/link-anfordern`); danach gilt nur noch der neue.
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
- Vor dem echten Start: Datenschutzerklärung, Impressum, AVV mit Hoster und Mail-Anbieter, Hinweise zu Minderjährigen.

## Offene Fragen fürs Team

1. **Trägt die Kalkulation?** Siehe `Kalkulation-Produkte.xlsx` – Kampagnenkosten kommen obendrauf.
2. **Wer macht den Vertrieb?** Das Geschäft entscheidet sich an mehreren hundert Telefonaten pro Jahr.
3. **Woher kommt das Kapital** für den ersten Wareneinkauf?
