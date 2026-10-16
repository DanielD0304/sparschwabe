#!/usr/bin/env bash
# Rollt einen Commit auf dem Raspberry Pi (Beta) aus: holen, Abhängigkeiten bei Bedarf, Build mit Migrationen,
# Dienst neu starten, Health-Check. Läuft automatisch im GitHub-Runner auf dem Pi (.github/workflows/deploy-pi.yml),
# lässt sich aber auch von Hand starten (Anleitung im README unter „Beta auf dem Raspberry Pi“):
#
#   /opt/sparschwabe/scripts/deploy-pi.sh            # Stand von origin/main
#   /opt/sparschwabe/scripts/deploy-pi.sh <commit>   # genau dieser Commit (muss auf main liegen)
#
# Variablen: APP_ORDNER (Standard /opt/sparschwabe), DIENST (Standard sparschwabe),
# HEALTH_URL (Standard http://127.0.0.1:3000/api/health).
# Braucht die sudo-Regel für „systemctl restart sparschwabe“ ohne Passwort (siehe README).
#
# Alles steckt in main(): bash liest die Funktion vollständig ein, bevor sie läuft – so stört es nicht, wenn
# git merge dieses Skript während des Laufs durch eine neue Fassung ersetzt.
set -euo pipefail

main() {
  local ordner="${APP_ORDNER:-/opt/sparschwabe}"
  local dienst="${DIENST:-sparschwabe}"
  local health="${HEALTH_URL:-http://127.0.0.1:3000/api/health}"
  local ziel="${1:-origin/main}"

  cd "$ordner"
  [ -f .env.production ] || { echo "[deploy] $ordner/.env.production fehlt" >&2; exit 1; }

  git fetch --quiet origin
  local vorher nachher
  vorher="$(git rev-parse HEAD)"
  # Nur vorwärts: lokale Änderungen oder ein abweichender Stand brechen ab, statt etwas zu überschreiben
  git merge --ff-only --quiet "$ziel"
  nachher="$(git rev-parse HEAD)"
  echo "[deploy] ${vorher:0:7} → ${nachher:0:7}"

  # npm ci nur, wenn sich package-lock.json seit der letzten Installation geändert hat
  local lock_stand
  lock_stand="$(sha256sum package-lock.json | cut -d' ' -f1)"
  if [ "$(cat node_modules/.lock-stand 2>/dev/null || true)" != "$lock_stand" ]; then
    echo "[deploy] Abhängigkeiten installieren"
    NODE_OPTIONS=--dns-result-order=ipv4first npm ci --no-audit --no-fund --fetch-retries=5
    echo "$lock_stand" > node_modules/.lock-stand
  fi

  # Build spielt vorher die Migrationen ein (scripts/migrate.mjs). Schlägt er fehl, bleibt der Dienst unangetastet.
  echo "[deploy] Build"
  (set -a && . ./.env.production && set +a && NEXT_TELEMETRY_DISABLED=1 npm run build)

  echo "[deploy] Dienst neu starten"
  sudo -n systemctl restart "$dienst"

  local i
  for i in $(seq 1 30); do
    if curl -fsS --max-time 5 "$health" 2>/dev/null | grep -q '"status":"ok"'; then
      echo "[deploy] Fertig: ${nachher:0:7} läuft, Health-Check ok"
      exit 0
    fi
    sleep 2
  done
  echo "[deploy] Health-Check nach 60 s nicht ok" >&2
  journalctl -u "$dienst" -n 40 --no-pager 2>/dev/null || true
  exit 1
}

main "$@"
exit
