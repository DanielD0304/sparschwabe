#!/usr/bin/env bash
# Prüft Backup und Wiederherstellung von Anfang bis Ende (Paket 16, läuft in der CI gegen einen Postgres-Dienst):
# Quelldatenbank migrieren, Testdaten anlegen, scripts/backup.sh, in eine leere Zieldatenbank mit
# scripts/wiederherstellen.sh zurückspielen, Zeilenzahlen aller Tabellen vergleichen.
#
#   PG_SERVER_URL=postgres://postgres:passwort@localhost:5432 scripts/backup-pruefen.sh
set -euo pipefail

: "${PG_SERVER_URL:?PG_SERVER_URL fehlt (Server ohne Datenbanknamen)}"
quelle="$PG_SERVER_URL/backup_quelle"
ziel="$PG_SERVER_URL/backup_ziel"
ordner="$(mktemp -d)"
trap 'rm -rf "$ordner"' EXIT

for db in backup_quelle backup_ziel; do
  psql "$PG_SERVER_URL/postgres" -qc "drop database if exists $db" -c "create database $db"
done

DATABASE_URL="$quelle" node scripts/migrate.mjs
psql "$quelle" -q <<'SQL'
insert into kontaktanfragen (id, name, email, gruppe, nachricht) values ('k_backup_1', 'Backup Test', 'backup@example.org', '', 'Zeile für den Wiederherstellungstest');
insert into mail_log (id, art, empfaenger, betreff, status) values ('m_backup_1', 'testmail', 'intern', 'Testmail', 'versendet');
insert into rechnungs_zaehler (kreis, letzte) values ('2099', 7);
SQL

DATABASE_URL="$quelle" BACKUP_ORDNER="$ordner" BACKUP_TAGE=30 bash scripts/backup.sh
dump="$(ls "$ordner"/sparschwabe-*.dump)"
ZIEL_DATABASE_URL="$ziel" bash scripts/wiederherstellen.sh "$dump" > "$ordner/ziel.txt"

zaehlen() {
  psql "$1" -At -F ' ' -c "
    select table_name, (xpath('/row/n/text()', query_to_xml(format('select count(*) as n from public.%I', table_name), false, true, '')))[1]::text::int
    from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by table_name"
  psql "$1" -At -c "select 'migrationen ' || count(*) from drizzle.__drizzle_migrations"
}
zaehlen "$quelle" > "$ordner/a.txt"
zaehlen "$ziel" > "$ordner/b.txt"
diff -u "$ordner/a.txt" "$ordner/b.txt"
[[ "$(psql "$ziel" -Atc "select letzte from rechnungs_zaehler where kreis = '2099'")" == "7" ]]
# Schutz: zweite Wiederherstellung in die gefüllte Datenbank muss ohne --ueberschreiben abbrechen
if ZIEL_DATABASE_URL="$ziel" bash scripts/wiederherstellen.sh "$dump" >/dev/null 2>&1; then
  echo "[backup-pruefen] Wiederherstellung hat eine gefüllte Datenbank ohne --ueberschreiben überschrieben" >&2
  exit 1
fi
echo "[backup-pruefen] OK: $(wc -l < "$ordner/a.txt") Tabellen, Zeilenzahlen und Migrationen gleich."
