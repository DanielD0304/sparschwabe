#!/usr/bin/env bash
# Tägliches Backup der Produktion auf dem Pi (crontab 02:30 aus scripts/pi/einrichten.sh): scripts/backup.sh mit den
# Werten aus /opt/sparschwabe-produktion/.env.production, danach Heartbeat. Variablen in dieser Datei:
#
#   BACKUP_KOPIE_ZIEL      Kopie außer Haus, z. B. storagebox:sparschwabe/ (Host „storagebox“ in ~/.ssh/config, Port 23)
#   BACKUP_AGE_EMPFAENGER  öffentlicher age-Schlüssel (age1…) – außer Haus geht nur die verschlüsselte Kopie;
#                          der private Schlüssel liegt nicht auf dem Pi, sondern im Passwort-Manager
#   HEARTBEAT_BACKUP       z. B. https://hc-ping.com/<uuid>; bei einem Fehler wird „/fail“ angehängt
#
# Lokal liegen die Backups in /var/backups/sparschwabe (30 Tage, siehe docs/betrieb.md „Backups“).
set -euo pipefail

ordner=/opt/sparschwabe-produktion
set -a
. "$ordner/.env.production"
set +a
export BACKUP_ORDNER="${BACKUP_ORDNER:-/var/backups/sparschwabe}"

melden() {
  [ -z "${HEARTBEAT_BACKUP:-}" ] || curl -fsS --max-time 10 --retry 3 -o /dev/null "$HEARTBEAT_BACKUP$1" || true
}

if bash "$ordner/scripts/backup.sh"; then
  melden ""
else
  status=$?
  echo "[backup] fehlgeschlagen (Exit $status)" >&2
  melden "/fail"
  exit "$status"
fi
