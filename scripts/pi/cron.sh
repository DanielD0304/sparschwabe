#!/usr/bin/env bash
# Ruft einen täglichen Cron einer Instanz auf dem Pi auf (crontab aus scripts/pi/einrichten.sh) und meldet das Ergebnis
# an einen Heartbeat-Dienst – so fällt auf, wenn ein Lauf fehlschlägt oder ganz ausbleibt.
#
#   scripts/pi/cron.sh produktion loeschen
#   scripts/pi/cron.sh staging erinnerungen
#
# CRON_SECRET kommt aus /opt/sparschwabe-<instanz>/.env.production (steht so nicht in der crontab und nicht in der
# Prozessliste). Heartbeat optional in derselben Datei: HEARTBEAT_CRON_LOESCHEN bzw. HEARTBEAT_CRON_ERINNERUNGEN, z. B.
# https://hc-ping.com/<uuid>; bei einem Fehler wird „/fail“ angehängt.
set -euo pipefail

instanz="${1:?Instanz fehlt (staging|produktion)}"
route="${2:?Route fehlt (loeschen|erinnerungen)}"
case "$instanz" in
  staging) port=3000 ;;
  produktion) port=3001 ;;
  *) echo "[cron] Unbekannte Instanz: $instanz" >&2; exit 2 ;;
esac
case "$route" in
  loeschen | erinnerungen) ;;
  *) echo "[cron] Unbekannte Route: $route" >&2; exit 2 ;;
esac

set -a
. "/opt/sparschwabe-$instanz/.env.production"
set +a
heartbeat_name="HEARTBEAT_CRON_${route^^}"
heartbeat="${!heartbeat_name:-}"

melden() {
  [ -z "$heartbeat" ] || curl -fsS --max-time 10 --retry 3 -o /dev/null "$heartbeat$1" || true
}

if curl -fsS --max-time 300 -H @<(printf 'Authorization: Bearer %s\n' "$CRON_SECRET") "http://127.0.0.1:$port/api/cron/$route"; then
  echo
  melden ""
else
  status=$?
  echo "[cron] $instanz/$route fehlgeschlagen (curl $status)" >&2
  melden "/fail"
  exit "$status"
fi
