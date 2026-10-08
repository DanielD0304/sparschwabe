CREATE TABLE "rate_limits" (
	"schluessel" text PRIMARY KEY NOT NULL,
	"anzahl" integer NOT NULL,
	"bis" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE INDEX "rate_limits_bis_idx" ON "rate_limits" USING btree ("bis");--> statement-breakpoint
-- Bestehende Dubletten (gleicher Name je Aktion, andere Schreibweise) zusammenführen, bevor der eindeutige Index kommt:
-- Bestellungen wandern zum ältesten Eintrag, die übrigen Einträge entfallen. Ohne Dubletten passiert nichts.
WITH rang AS (
	SELECT "id", first_value("id") OVER (PARTITION BY "aktion_code", lower("name") ORDER BY "erstellt", "id") AS "behalten"
	FROM "teilnehmer"
)
UPDATE "bestellungen" b SET "teilnehmer_id" = rang."behalten" FROM rang WHERE b."teilnehmer_id" = rang."id" AND rang."id" <> rang."behalten";--> statement-breakpoint
DELETE FROM "teilnehmer" t USING "teilnehmer" a
WHERE t."aktion_code" = a."aktion_code" AND lower(t."name") = lower(a."name") AND (a."erstellt", a."id") < (t."erstellt", t."id");--> statement-breakpoint
CREATE UNIQUE INDEX "teilnehmer_aktion_name_uidx" ON "teilnehmer" USING btree ("aktion_code",lower("name"));