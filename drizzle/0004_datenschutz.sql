-- Paket 06: Bestätigungen beim Anlegen (bestehende Aktionen bleiben leer) und zufälliger Schlüssel für persönliche Links.
-- Bestehende Teilnehmende bekommen je einen Schlüssel aus einer Zufalls-UUID (122 Zufallsbits, keine Erweiterung nötig).
ALTER TABLE "aktionen" ADD COLUMN "volljaehrig_bestaetigt_am" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "aktionen" ADD COLUMN "schulleitung_bestaetigt_am" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "teilnehmer" ADD COLUMN "schluessel" text;--> statement-breakpoint
UPDATE "teilnehmer" SET "schluessel" = replace(gen_random_uuid()::text, '-', '');--> statement-breakpoint
ALTER TABLE "teilnehmer" ALTER COLUMN "schluessel" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "teilnehmer" ADD CONSTRAINT "teilnehmer_schluessel_unique" UNIQUE("schluessel");
