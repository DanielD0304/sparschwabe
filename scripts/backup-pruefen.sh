#!/usr/bin/env bash
# Prüft Backup und Wiederherstellung von Anfang bis Ende (Paket 16, läuft in der CI gegen einen Postgres-Dienst):
# Quelldatenbank migrieren, Testdaten anlegen, scripts/backup.sh, in eine leere Zieldatenbank mit
# scripts/wiederherstellen.sh zurückspielen, Zeilenzahlen aller Tabellen vergleichen – auch für die mit age
# verschlüsselte Kopie außer Haus. Braucht psql, pg_dump, rsync und age.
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

# Verschlüsselte Kopie außer Haus (BACKUP_AGE_EMPFAENGER): Nur *.dump.age verlässt den Rechner, das Ziel wird gespiegelt
# (zu alte Kopien verschwinden auch dort, fremde Dateien bleiben), Wiederherstellung mit dem privaten age-Schlüssel.
fehler() { echo "[backup-pruefen] $*" >&2; exit 1; }
command -v age > /dev/null || fehler "age fehlt (apt install age)"
age-keygen -o "$ordner/schluessel.txt" 2> /dev/null
b="$ordner/b"
kopie="$ordner/kopie"
mkdir -p "$b/aussen" "$kopie"
touch -d '40 days ago' "$b/aussen/sparschwabe-20000101-000000.dump.age" "$kopie/sparschwabe-20000101-000000.dump.age"
touch "$kopie/fremde-datei.txt"
DATABASE_URL="$quelle" BACKUP_ORDNER="$b" BACKUP_TAGE=30 BACKUP_KOPIE_ZIEL="$kopie/" \
  BACKUP_AGE_EMPFAENGER="$(age-keygen -y "$ordner/schluessel.txt")" bash scripts/backup.sh
[[ ! -e "$kopie/sparschwabe-20000101-000000.dump.age" ]] || fehler "zu alte Kopie am Ziel nicht gelöscht"
[[ -e "$kopie/fremde-datei.txt" ]] || fehler "fremde Datei am Ziel gelöscht"
[[ -z "$(find "$kopie" -name '*.dump' -o -name '*.dump.sha256')" ]] || fehler "unverschlüsseltes Backup am Kopie-Ziel"
age_kopie="$(ls "$kopie"/sparschwabe-*.dump.age)"
[[ "$(wc -l <<< "$age_kopie")" == 1 && -f "$age_kopie.sha256" ]] || fehler "erwartet genau eine .age-Kopie mit Prüfsumme: $(ls "$kopie")"
! pg_restore --list "$age_kopie" > /dev/null 2>&1 || fehler "Kopie ist nicht verschlüsselt"
psql "$PG_SERVER_URL/postgres" -qc "drop database if exists backup_ziel_age" -c "create database backup_ziel_age"
ZIEL_DATABASE_URL="$PG_SERVER_URL/backup_ziel_age" AGE_SCHLUESSEL="$ordner/schluessel.txt" \
  bash scripts/wiederherstellen.sh "$age_kopie" > /dev/null
zaehlen "$PG_SERVER_URL/backup_ziel_age" > "$ordner/c.txt"
diff -u "$ordner/a.txt" "$ordner/c.txt"

echo "[backup-pruefen] OK: $(wc -l < "$ordner/a.txt") Tabellen, Zeilenzahlen und Migrationen gleich (auch aus der verschlüsselten Kopie)."
