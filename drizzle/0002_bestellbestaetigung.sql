-- Bestehende Bestellungen gelten als bestätigt (Zeitpunkt = Bestelldatum) und bekommen einen eigenen Zugriffsschlüssel.
-- Zwei Zufalls-UUIDs ergeben 244 Zufallsbits (mehr als die 18 Byte neuer Schlüssel) und brauchen keine Erweiterung.
ALTER TABLE "bestellungen" ADD COLUMN "status" text NOT NULL DEFAULT 'bestaetigt';--> statement-breakpoint
ALTER TABLE "bestellungen" ALTER COLUMN "status" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "bestellungen" ADD COLUMN "bestaetigt_am" timestamp with time zone;--> statement-breakpoint
UPDATE "bestellungen" SET "bestaetigt_am" = "datum";--> statement-breakpoint
ALTER TABLE "bestellungen" ADD COLUMN "zugriffs_token" text;--> statement-breakpoint
UPDATE "bestellungen" SET "zugriffs_token" = replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');--> statement-breakpoint
ALTER TABLE "bestellungen" ALTER COLUMN "zugriffs_token" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "bestellungen" ADD CONSTRAINT "bestellungen_zugriffs_token_unique" UNIQUE("zugriffs_token");
