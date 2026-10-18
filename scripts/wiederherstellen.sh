#!/usr/bin/env bash
# Stellt ein Backup aus scripts/backup.sh in eine Datenbank wieder her (Paket 16, Ablauf in docs/betrieb.md).
#
#   ZIEL_DATABASE_URL=postgres://…/sparschwabe_wiederhergestellt scripts/wiederherstellen.sh /var/backups/sparschwabe/sparschwabe-….dump
#
# Verschlüsselte Kopie von außer Haus (*.dump.age): zusätzlich AGE_SCHLUESSEL=<Datei mit dem privaten age-Schlüssel>.
# Entschlüsselt wird in eine temporäre Datei, die am Ende gelöscht wird.
#
# Bewusst eine eigene Variable statt DATABASE_URL: Wiederhergestellt wird zuerst in eine neue, leere Datenbank (oder auf
# Staging), geprüft, und erst dann umgeschaltet. In eine Datenbank mit Tabellen wird nur mit --ueberschreiben geschrieben.
set -euo pipefail

datei="${1:?Pfad zur .dump- bzw. .dump.age-Datei fehlt}"
: "${ZIEL_DATABASE_URL:?ZIEL_DATABASE_URL fehlt}"
ueberschreiben="${2:-}"

if [[ -f "$datei.sha256" ]]; then
  (cd "$(dirname "$datei")" && sha256sum --check --quiet "$(basename "$datei").sha256")
fi

vorhanden="$(psql "$ZIEL_DATABASE_URL" -Atc "select count(*) from information_schema.tables where table_schema = 'public'")"
if [[ "$vorhanden" != "0" && "$ueberschreiben" != "--ueberschreiben" ]]; then
  echo "[wiederherstellen] Ziel enthält schon $vorhanden Tabellen. Abbruch (zum Ersetzen: --ueberschreiben anhängen)." >&2
  exit 1
fi

if [[ "$datei" == *.age ]]; then
  : "${AGE_SCHLUESSEL:?AGE_SCHLUESSEL fehlt (Datei mit dem privaten age-Schlüssel)}"
  klar="$(mktemp)"
  trap 'rm -f "$klar"' EXIT
  age --decrypt --identity "$AGE_SCHLUESSEL" --output "$klar" "$datei"
  datei="$klar"
fi

pg_restore --clean --if-exists --no-owner --no-privileges --single-transaction --exit-on-error --dbname="$ZIEL_DATABASE_URL" "$datei"

echo "[wiederherstellen] Fertig. Zeilen je Tabelle:"
psql "$ZIEL_DATABASE_URL" -At -F ' ' -c "
  select table_name, (xpath('/row/n/text()', query_to_xml(format('select count(*) as n from public.%I', table_name), false, true, '')))[1]::text::int
  from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by table_name"
