#!/usr/bin/env bash
# Rollt einen Stand auf dem Raspberry Pi aus – Staging oder Produktion, je nach Variablen: Stand holen, Abhängigkeiten
# bei Bedarf, Build mit Migrationen, Dienst neu starten, Health-Check; schlägt der fehl, läuft wieder der alte Stand.
# Läuft automatisch im GitHub-Runner auf dem Pi (.github/workflows/deploy-staging.yml bzw. deploy-produktion.yml),
# lässt sich aber auch von Hand starten (Anleitung im README unter „Raspberry Pi: Produktion und Staging“):
#
#   scripts/deploy-pi.sh                 # Staging, Stand von origin/main
#   scripts/deploy-pi.sh <commit|tag>    # genau dieser Stand (muss auf main liegen)
#   APP_ORDNER=/opt/sparschwabe-produktion DIENST=sparschwabe-produktion \
#     HEALTH_URL=http://127.0.0.1:3001/api/health scripts/deploy-pi.sh v1.2.0
#
# Variablen: APP_ORDNER (Standard /opt/sparschwabe-staging), DIENST (Standard sparschwabe-staging),
# HEALTH_URL (Standard http://127.0.0.1:3000/api/health), NUR_VORWAERTS=1 (ältere Stände als den laufenden überspringen,
# für das automatische Ausrollen auf Staging). Braucht die sudo-Regel aus scripts/pi/einrichten.sh.
#
# Gebaut wird abwechselnd in .next-a und .next-b, immer in den Ordner, der gerade nicht läuft: `next build` leert seinen
# Ausgabeordner zuerst, im laufenden Ordner bekämen Besucher während des Builds Fehler. Welcher Ordner und welcher
# Commit laufen, steht in $APP_ORDNER/.stand (NEXT_DIST_DIR, GIT_COMMIT) – die systemd-Unit liest die Datei ein.
#
# Alles steckt in main(): bash liest die Funktion vollständig ein, bevor sie läuft – so stört es nicht, wenn der
# Checkout dieses Skript während des Laufs durch eine andere Fassung ersetzt.
set -euo pipefail

main() {
  local ordner="${APP_ORDNER:-/opt/sparschwabe-staging}"
  local dienst="${DIENST:-sparschwabe-staging}"
  local health="${HEALTH_URL:-http://127.0.0.1:3000/api/health}"
  local ziel="${1:-origin/main}"

  cd "$ordner"
  [ -f .env.production ] || { echo "[deploy] $ordner/.env.production fehlt" >&2; exit 1; }

  # Nie zwei Läufe im selben Ordner gleichzeitig (Workflow und Handstart)
  exec 9> .deploy.lock
  flock -n 9 || { echo "[deploy] In $ordner läuft schon ein Deployment" >&2; exit 1; }

  git fetch --quiet --tags --force origin
  local commit
  commit="$(git rev-parse --verify --quiet "$ziel^{commit}")" || { echo "[deploy] Stand $ziel gibt es nicht" >&2; exit 1; }
  git merge-base --is-ancestor "$commit" origin/main || { echo "[deploy] $ziel (${commit:0:7}) liegt nicht auf main – Abbruch" >&2; exit 1; }

  # Laufender Stand: Build-Ordner und Commit aus .stand; ohne .stand (vor dem ersten Lauf) .next und HEAD
  local aktiv=".next" laufend
  laufend="$(git rev-parse HEAD)"
  if [ -f .stand ]; then
    aktiv="$(sed -n 's/^NEXT_DIST_DIR=//p' .stand)"
    laufend="$(sed -n 's/^GIT_COMMIT=//p' .stand)"
  fi
  if [ -n "${NUR_VORWAERTS:-}" ] && [ "$laufend" != "$commit" ] && git merge-base --is-ancestor "$commit" "$laufend" 2>/dev/null; then
    echo "[deploy] ${commit:0:7} ist älter als der laufende Stand ${laufend:0:7} – übersprungen"
    exit 0
  fi
  local neu=".next-a"
  [ "$aktiv" = ".next-a" ] && neu=".next-b"

  # Ohne --force: lokale Änderungen im Ordner brechen ab, statt überschrieben zu werden
  git -c advice.detachedHead=false checkout --quiet --detach "$commit"
  echo "[deploy] ${laufend:0:7} → ${commit:0:7} (Build in $neu, bis zum Neustart läuft $aktiv)"
  # Scheitert etwas vor dem Neustart, läuft der alte Build weiter – dann auch den Quellstand zurückholen
  # (public/ und next.config.ts liest der laufende Dienst aus dem Ordner)
  trap 'echo "[deploy] Fehlgeschlagen – ${laufend:0:7} läuft unverändert weiter" >&2; git -c advice.detachedHead=false checkout --quiet --detach "$laufend" || true' ERR

  # npm ci nur, wenn sich package-lock.json seit der letzten Installation geändert hat
  local lock_stand
  lock_stand="$(sha256sum package-lock.json | cut -d' ' -f1)"
  if [ "$(cat node_modules/.lock-stand 2>/dev/null || true)" != "$lock_stand" ]; then
    echo "[deploy] Abhängigkeiten installieren"
    NODE_OPTIONS=--dns-result-order=ipv4first npm ci --no-audit --no-fund --fetch-retries=5
    echo "$lock_stand" > node_modules/.lock-stand
  fi

  # Build spielt vorher die Migrationen ein (scripts/migrate.mjs). Schlägt er fehl, läuft der alte Stand unverändert weiter.
  echo "[deploy] Build"
  (set -a && . ./.env.production && set +a && NEXT_DIST_DIR="$neu" GIT_COMMIT="$commit" NEXT_TELEMETRY_DISABLED=1 npm run build)
  trap - ERR

  rm -f .stand.vorher
  [ -f .stand ] && cp .stand .stand.vorher
  printf 'NEXT_DIST_DIR=%s\nGIT_COMMIT=%s\n' "$neu" "$commit" > .stand.neu
  mv .stand.neu .stand
  echo "[deploy] Dienst neu starten"
  sudo -n systemctl restart "$dienst"

  if laeuft "$health" "$commit"; then
    # Build-Ordner aus der Zeit vor .next-a/.next-b
    [ "$aktiv" = ".next" ] && rm -rf .next
    echo "[deploy] Fertig: ${commit:0:7} läuft, Health-Check ok"
    exit 0
  fi

  echo "[deploy] Health-Check nach 60 s nicht ok – zurück auf ${laufend:0:7}" >&2
  journalctl -u "$dienst" -n 40 --no-pager 2>/dev/null || true
  if [ -f .stand.vorher ]; then mv .stand.vorher .stand; else rm -f .stand; fi
  git -c advice.detachedHead=false checkout --quiet --detach "$laufend" || true
  sudo -n systemctl restart "$dienst"
  # Ohne .stand (alter Build in .next) meldet der Dienst keinen Commit
  local erwartet="$laufend"
  [ -f .stand ] || erwartet=""
  if laeuft "$health" "$erwartet"; then
    echo "[deploy] Alter Stand ${laufend:0:7} läuft wieder" >&2
  else
    echo "[deploy] Auch der alte Stand antwortet nicht – bitte auf dem Pi nachsehen" >&2
  fi
  exit 1
}

# Wartet bis zu 60 s auf "status":"ok" – und, falls angegeben, auf genau diesen Commit (dann antwortet sicher der neue Prozess)
laeuft() {
  local url="$1" commit="$2" antwort i
  for i in $(seq 1 30); do
    antwort="$(curl -fsS --max-time 5 "$url" 2>/dev/null || true)"
    if grep -q '"status":"ok"' <<<"$antwort" && { [ -z "$commit" ] || grep -q "\"commit\":\"${commit:0:12}\"" <<<"$antwort"; }; then
      return 0
    fi
    sleep 2
  done
  return 1
}

main "$@"
exit
