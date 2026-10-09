ALTER TABLE "aktionen" ADD COLUMN "abgeschlossen_am" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "aktionen" ADD COLUMN "anonymisiert_am" timestamp with time zone;--> statement-breakpoint
-- Bereits abgeschlossene Aktionen: der genaue Zeitpunkt ist unbekannt, die Löschfrist läuft daher ab dieser Migration.
UPDATE "aktionen" SET "abgeschlossen_am" = now() WHERE "status" = 'abgeschlossen';
