#!/usr/bin/env bash
# Einrichtung des Raspberry Pi für Staging und Produktion (README → „Raspberry Pi: Produktion und Staging“).
# Mit sudo ausführen; mehrfach ausführbar – was schon eingerichtet ist, bleibt, wie es ist.
#
#   sudo bash einrichten.sh
#
# 1. Pakete: age (Backup-Verschlüsselung), unattended-upgrades (Sicherheitsupdates), cloudflared (offizielles
#    apt-Repository von Cloudflare, für den Tunnel der Produktion)
# 2. Staging: aus /opt/sparschwabe und dem Dienst „sparschwabe“ (Beta-Einrichtung) werden /opt/sparschwabe-staging und
#    „sparschwabe-staging“ (Port 3000; Tailscale Funnel bleibt unverändert)
# 3. Produktion: /opt/sparschwabe-produktion (git clone), Postgres-Rolle und -Datenbank sparschwabe_produktion,
#    .env.production mit zufälligem Datenbank-Passwort und CRON_SECRET, Dienst „sparschwabe-produktion“ (Port 3001;
#    läuft erst ab dem ersten Release-Tag). Jede Rolle kommt nur in ihre eigene Datenbank.
# 4. sudo-Regel: Neustart beider Dienste ohne Passwort (für scripts/deploy-pi.sh im GitHub-Runner), sonst nichts
# 5. Backup-Ordner /var/backups/sparschwabe und crontab des Nutzers (Backup, Crons beider Instanzen)
#
# Variable NUTZER (Standard: wer sudo aufgerufen hat): dem gehören die Ordner, unter ihm laufen Dienste, Runner, Crons.
# Das Skript ist bewusst eigenständig (keine Vorlagen-Dateien), damit es sich vor dem ersten Ausrollen einzeln kopieren lässt.
set -euo pipefail

[ "$(id -u)" = 0 ] || { echo "Bitte mit sudo ausführen: sudo bash $0" >&2; exit 1; }
NUTZER="${NUTZER:-${SUDO_USER:-}}"
[ -n "$NUTZER" ] && [ "$NUTZER" != root ] || { echo "NUTZER fehlt (der Nutzer, unter dem die Dienste laufen)" >&2; exit 1; }
ALT=/opt/sparschwabe
STAGING=/opt/sparschwabe-staging
PRODUKTION=/opt/sparschwabe-produktion
cd /tmp # postgres und NUTZER dürfen das Arbeitsverzeichnis lesen

schritt() { printf '\n== %s\n' "$*"; }
als_nutzer() { sudo -u "$NUTZER" -H "$@"; }
pg() { sudo -u postgres psql -q -v ON_ERROR_STOP=1 "$@"; }
pg_wert() { sudo -u postgres psql -Atc "$1"; }

unit() {
  local instanz="$1" port="$2" beschreibung="$3" ordner="/opt/sparschwabe-$1"
  cat > "/etc/systemd/system/sparschwabe-$instanz.service" <<UNIT
# Angelegt von scripts/pi/einrichten.sh – Änderungen dort machen und das Skript erneut ausführen.
[Unit]
Description=$beschreibung
After=network-online.target postgresql.service
Wants=network-online.target

[Service]
User=$NUTZER
WorkingDirectory=$ordner
EnvironmentFile=$ordner/.env.production
# Build-Ordner und Commit des laufenden Stands, geschrieben von scripts/deploy-pi.sh
EnvironmentFile=-$ordner/.stand
ExecStart=/usr/bin/npm start -- -H 127.0.0.1 -p $port
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
UNIT
}

health_ok() {
  local i
  for i in $(seq 1 30); do
    curl -fsS --max-time 5 "$1" 2>/dev/null | grep -q '"status":"ok"' && return 0
    sleep 2
  done
  return 1
}

env_produktion() {
  cat <<ENV
# Produktion auf dem Raspberry Pi – angelegt von scripts/pi/einrichten.sh. Nie committen, nie weitergeben.
# Bedeutung aller Variablen: .env.example. Nach einer Änderung neu ausrollen: Actions → „Deploy Produktion“ →
# „Run workflow“ mit dem laufenden Tag (NEXT_PUBLIC_* und UMGEBUNG wirken erst nach einem Build).
# Werte mit Leerzeichen oder < > in doppelte Anführungszeichen setzen. Keine Kommentare hinter einem Wert.

UMGEBUNG=produktion
DATABASE_URL=$1
CRON_SECRET=$2
# Bis die Domain da ist: Test per SSH-Weiterleitung (ssh -L 3001:127.0.0.1:3001 …) unter http://localhost:3001
NEXT_PUBLIC_SITE_URL=http://localhost:3001
# Mit Cloudflare Tunnel auf cf-connecting-ip setzen, vorher leer lassen
IP_KOPFZEILE=
NEXT_PUBLIC_PROTOTYP=false
DEMO_DATEN=false
# Erst beim echten Livegang auf true (Rechtstexte final)
NEXT_PUBLIC_INDEXIERUNG=false
LOESCHFRIST_TAGE=90

ADMIN_ERSTE_EMAIL=
BESTELL_MAIL_AN=
SMTP_HOST=
SMTP_PORT=587
SMTP_USER=
SMTP_PASS=
MAIL_ABSENDER=

FEHLER_DSN=
FEHLERBERICHTE=an

RECHNUNG_ABSENDER_NAME=
RECHNUNG_ABSENDER_ANSCHRIFT=
RECHNUNG_ABSENDER_EMAIL=
RECHNUNG_ABSENDER_TELEFON=
RECHNUNG_STEUERNUMMER=
RECHNUNG_UST_ID=
RECHNUNG_KONTOINHABER=
RECHNUNG_IBAN=
RECHNUNG_BIC=
RECHNUNG_BANK=
RECHNUNG_ZAHLUNGSZIEL_TAGE=14
RECHNUNG_NUMMER_FORMAT="SW-{JAHR}-{NR}"
RECHNUNG_KLEINUNTERNEHMER=false

# Nur für die Skripte auf dem Pi (scripts/pi/backup-produktion.sh, scripts/pi/cron.sh), die App liest sie nicht
BACKUP_KOPIE_ZIEL=
BACKUP_AGE_EMPFAENGER=
HEARTBEAT_BACKUP=
HEARTBEAT_CRON_LOESCHEN=
HEARTBEAT_CRON_ERINNERUNGEN=
ENV
}

# ---------- 1. Pakete ----------
schritt "Pakete (age, unattended-upgrades, cloudflared)"
if [ ! -f /etc/apt/sources.list.d/cloudflared.list ]; then
  install -d -m 0755 /usr/share/keyrings
  curl -fsSL https://pkg.cloudflare.com/cloudflare-main.gpg -o /usr/share/keyrings/cloudflare-main.gpg
  echo "deb [signed-by=/usr/share/keyrings/cloudflare-main.gpg] https://pkg.cloudflare.com/cloudflared any main" > /etc/apt/sources.list.d/cloudflared.list
fi
apt-get update -qq
DEBIAN_FRONTEND=noninteractive apt-get install -y -qq age unattended-upgrades cloudflared > /dev/null
# Sicherheitsupdates täglich automatisch (Debian-Voreinstellung von unattended-upgrades: nur das Security-Repository)
printf 'APT::Periodic::Update-Package-Lists "1";\nAPT::Periodic::Unattended-Upgrade "1";\n' > /etc/apt/apt.conf.d/20auto-upgrades
echo "ok: $(age --version 2>/dev/null | head -1), $(cloudflared --version 2>/dev/null | head -1)"

# ---------- 2. Staging ----------
schritt "Staging ($STAGING, Port 3000)"
if [ -d "$ALT/.git" ] && [ ! -L "$ALT" ] && [ ! -e "$STAGING" ]; then
  systemctl stop sparschwabe 2>/dev/null || true
  systemctl disable --quiet sparschwabe 2>/dev/null || true
  rm -f /etc/systemd/system/sparschwabe.service
  mv "$ALT" "$STAGING"
  echo "verschoben: $ALT → $STAGING, alter Dienst „sparschwabe“ entfernt"
fi
[ -d "$STAGING/.git" ] || { echo "$STAGING fehlt – erst Staging einrichten (README)" >&2; exit 1; }
[ -f "$STAGING/.env.production" ] || { echo "$STAGING/.env.production fehlt" >&2; exit 1; }
unit staging 3000 "Sparschwabe Staging (Port 3000, Tailscale Funnel)"

# ---------- 3. Produktion ----------
schritt "Produktion ($PRODUKTION, Port 3001)"
if [ ! -d "$PRODUKTION/.git" ]; then
  install -d -o "$NUTZER" -g "$NUTZER" -m 0755 "$PRODUKTION"
  als_nutzer git clone --quiet "$(als_nutzer git -C "$STAGING" remote get-url origin)" "$PRODUKTION"
  echo "geklont nach $PRODUKTION"
fi
rolle_da="$(pg_wert "select 1 from pg_roles where rolname = 'sparschwabe_produktion'")"
if [ -f "$PRODUKTION/.env.production" ]; then
  [ "$rolle_da" = 1 ] || { echo "$PRODUKTION/.env.production gibt es, aber nicht die Postgres-Rolle sparschwabe_produktion" >&2; exit 1; }
  echo "$PRODUKTION/.env.production gibt es schon – bleibt unverändert"
else
  [ "$rolle_da" != 1 ] || { echo "Rolle sparschwabe_produktion gibt es schon, aber keine .env.production – Passwort unbekannt. Abbruch." >&2; exit 1; }
  passwort="$(openssl rand -hex 24)"
  # Passwort über stdin, nicht als Argument (sonst kurz in der Prozessliste sichtbar)
  pg <<SQL
create role sparschwabe_produktion login password '$passwort';
SQL
  [ "$(pg_wert "select 1 from pg_database where datname = 'sparschwabe_produktion'")" = 1 ] \
    || pg -c "create database sparschwabe_produktion owner sparschwabe_produktion"
  umask 077
  env_produktion "postgres://sparschwabe_produktion:$passwort@localhost:5432/sparschwabe_produktion" "$(openssl rand -hex 32)" \
    > "$PRODUKTION/.env.production"
  umask 022
  chown "$NUTZER:$NUTZER" "$PRODUKTION/.env.production"
  chmod 600 "$PRODUKTION/.env.production"
  echo "Rolle und Datenbank sparschwabe_produktion angelegt, $PRODUKTION/.env.production geschrieben"
fi
# Jede Rolle kommt nur in ihre eigene Datenbank (Staging: Rolle und Datenbank „sparschwabe“)
pg -c "revoke connect on database sparschwabe_produktion from public" -c "grant connect on database sparschwabe_produktion to sparschwabe_produktion"
if [ "$(pg_wert "select 1 from pg_database where datname = 'sparschwabe'")" = 1 ] && [ "$(pg_wert "select 1 from pg_roles where rolname = 'sparschwabe'")" = 1 ]; then
  pg -c "revoke connect on database sparschwabe from public" -c "grant connect on database sparschwabe to sparschwabe"
fi
unit produktion 3001 "Sparschwabe Produktion (Port 3001, Cloudflare Tunnel)"

# ---------- 4. sudo-Regel ----------
schritt "sudo-Regel für den Neustart der Dienste"
regel=/etc/sudoers.d/sparschwabe-neustart
# Solange der Name einen Punkt enthält, liest sudo die Datei nicht – erst prüfen, dann umbenennen
cat > "$regel.neu" <<SUDO
# Angelegt von scripts/pi/einrichten.sh: Neustart der Sparschwabe-Dienste ohne Passwort (scripts/deploy-pi.sh im GitHub-Runner)
$NUTZER ALL=(root) NOPASSWD: /usr/bin/systemctl restart sparschwabe-staging, /usr/bin/systemctl restart sparschwabe-staging.service, /usr/bin/systemctl restart sparschwabe-produktion, /usr/bin/systemctl restart sparschwabe-produktion.service
SUDO
chmod 440 "$regel.neu"
visudo -cqf "$regel.neu"
mv "$regel.neu" "$regel"
rm -f /etc/sudoers.d/sparschwabe-restart
echo "ok: $regel"

# ---------- 5. Backup-Ordner und crontab ----------
schritt "Backup-Ordner und crontab"
install -d -o "$NUTZER" -g "$NUTZER" -m 0700 /var/backups/sparschwabe
# Eigener Block zwischen Markierungen; alte Beta-Zeilen (/opt/sparschwabe/.env.production) fliegen raus
{
  als_nutzer crontab -l 2>/dev/null \
    | sed '/^# >>> sparschwabe/,/^# <<< sparschwabe/d' \
    | grep -vF "$ALT/.env.production" || true
  cat <<CRON
# >>> sparschwabe (angelegt von scripts/pi/einrichten.sh – Änderungen dort machen). Ausgabe: journalctl -t sparschwabe-cron
30 2 * * * $PRODUKTION/scripts/pi/backup-produktion.sh 2>&1 | logger -t sparschwabe-cron
0 3 * * * $STAGING/scripts/pi/cron.sh staging loeschen 2>&1 | logger -t sparschwabe-cron
0 7 * * * $STAGING/scripts/pi/cron.sh staging erinnerungen 2>&1 | logger -t sparschwabe-cron
5 3 * * * $PRODUKTION/scripts/pi/cron.sh produktion loeschen 2>&1 | logger -t sparschwabe-cron
5 7 * * * $PRODUKTION/scripts/pi/cron.sh produktion erinnerungen 2>&1 | logger -t sparschwabe-cron
# <<< sparschwabe
CRON
} | als_nutzer crontab -
echo "ok: crontab von $NUTZER"

# ---------- Dienste ----------
schritt "Dienste"
systemctl daemon-reload
systemctl enable --quiet sparschwabe-staging sparschwabe-produktion
systemctl start sparschwabe-staging
if health_ok http://127.0.0.1:3000/api/health; then
  echo "ok: Staging antwortet"
else
  # Nach dem Verschieben passt der alte Build evtl. nicht mehr zum Ordner – einmal neu bauen
  echo "Staging antwortet nicht – baue neu …"
  als_nutzer bash -c "cd '$STAGING' && set -a && . ./.env.production && set +a && NEXT_TELEMETRY_DISABLED=1 npm run build"
  systemctl restart sparschwabe-staging
  health_ok http://127.0.0.1:3000/api/health && echo "ok: Staging antwortet" || { echo "Staging antwortet weiter nicht: journalctl -u sparschwabe-staging" >&2; exit 1; }
fi

cat <<FERTIG

Fertig. Weiter (README → „Raspberry Pi: Produktion und Staging“):
  1. $PRODUKTION/.env.production vervollständigen (ADMIN_ERSTE_EMAIL, Mail, RECHNUNG_*)
  2. Pull Request mit den neuen Workflows mergen → „Deploy Staging“ läuft über $STAGING
  3. Ersten Release-Tag setzen (z. B. v0.1.0) → „Deploy Produktion“ startet $PRODUKTION auf Port 3001
FERTIG
