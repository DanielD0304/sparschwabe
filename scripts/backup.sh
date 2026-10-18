#!/usr/bin/env bash
# Tägliches Datenbank-Backup (Paket 16, Anleitung in docs/betrieb.md).
# Erstellt einen pg_dump im Custom-Format, prüft ihn, legt eine Prüfsumme daneben, kopiert ihn optional auf einen
# zweiten Ort (z. B. Hetzner Storage Box) und löscht Backups, die älter als BACKUP_TAGE (Standard 30) sind.
#
#   DATABASE_URL=postgres://… BACKUP_ORDNER=/var/backups/sparschwabe scripts/backup.sh
#
# Variablen: DATABASE_URL (Pflicht), BACKUP_ORDNER (Standard /var/backups/sparschwabe), BACKUP_TAGE (Standard 30),
# BACKUP_KOPIE_ZIEL (optional, rsync-Ziel, z. B. u123456@u123456.your-storagebox.de:sparschwabe/ – SSH-Schlüssel nötig),
# BACKUP_AGE_EMPFAENGER (optional, öffentlicher age-Schlüssel age1…): Dann geht nur eine verschlüsselte Kopie
# (*.dump.age aus dem Unterordner aussen/) an BACKUP_KOPIE_ZIEL, und das Ziel wird gespiegelt (rsync --delete) – dort
# gilt dieselbe Aufbewahrung wie lokal. Entschlüsseln nur mit dem privaten Schlüssel (scripts/wiederherstellen.sh).
# Braucht pg_dump/pg_restore mindestens in der Version des Datenbankservers. Backups enthalten personenbezogene Daten:
# Ordner nur für den Backup-Nutzer lesbar, Kopien nur in der EU.
set -euo pipefail

: "${DATABASE_URL:?DATABASE_URL fehlt}"
ORDNER="${BACKUP_ORDNER:-/var/backups/sparschwabe}"
TAGE="${BACKUP_TAGE:-30}"
EMPFAENGER="${BACKUP_AGE_EMPFAENGER:-}"

umask 077
mkdir -p "$ORDNER"
name="sparschwabe-$(date -u +%Y%m%d-%H%M%S).dump"
teil="$ORDNER/.$name.teil"
teil_age="$ORDNER/aussen/.$name.age.teil"
trap 'rm -f "$teil" "$teil_age"' EXIT

pg_dump --format=custom --compress=6 --no-owner --no-privileges --dbname="$DATABASE_URL" --file="$teil"
# Plausibilität: Inhaltsverzeichnis lesbar und die wichtigsten Tabellen enthalten
inhalt="$(pg_restore --list "$teil")"
for tabelle in aktionen bestellungen teilnehmer rechnungen; do
  grep -Eq "TABLE DATA public $tabelle( |$)" <<<"$inhalt" || { echo "[backup] Tabelle $tabelle fehlt im Dump" >&2; exit 1; }
done
mv "$teil" "$ORDNER/$name"
(cd "$ORDNER" && sha256sum "$name" > "$name.sha256")
groesse="$(du -h "$ORDNER/$name" | cut -f1)"

if [[ -n "$EMPFAENGER" ]]; then
  mkdir -p "$ORDNER/aussen"
  age --encrypt --recipient "$EMPFAENGER" --output "$teil_age" "$ORDNER/$name"
  mv "$teil_age" "$ORDNER/aussen/$name.age"
  (cd "$ORDNER/aussen" && sha256sum "$name.age" > "$name.age.sha256")
fi

# Aufbewahrung (vor der Kopie, damit ein gespiegeltes Ziel dieselben Tage enthält)
find "$ORDNER" -maxdepth 2 -name 'sparschwabe-*.dump*' -type f -mtime "+$((TAGE - 1))" -delete

if [[ -n "${BACKUP_KOPIE_ZIEL:-}" ]]; then
  if [[ -n "$EMPFAENGER" ]]; then
    # Nur Verschlüsseltes verlässt den Rechner. --delete betrifft nur sparschwabe-*.dump.age*, andere Dateien am Ziel bleiben.
    rsync -a --delete --include='sparschwabe-*.dump.age' --include='sparschwabe-*.dump.age.sha256' --exclude='*' \
      "$ORDNER/aussen/" "$BACKUP_KOPIE_ZIEL"
  else
    # Aufbewahrung am Kopie-Ziel: eigene Regel (siehe docs/betrieb.md)
    rsync -a "$ORDNER/$name" "$ORDNER/$name.sha256" "$BACKUP_KOPIE_ZIEL"
  fi
fi

echo "{\"ereignis\":\"backup_fertig\",\"datei\":\"$name\",\"groesse\":\"$groesse\",\"verschluesselt\":$([[ -n "$EMPFAENGER" ]] && echo true || echo false),\"kopie\":$([[ -n "${BACKUP_KOPIE_ZIEL:-}" ]] && echo true || echo false)}"
