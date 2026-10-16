-- Anfragen (AD-09, WE-06, Hersteller & Partner): Art, art-spezifische Angaben, Status, Wiedervorlage und Notiz des Teams.
-- Nur neue Spalten mit Standardwerten; bestehende Kontaktanfragen werden zu Art „kontakt“ mit Status „neu“.
ALTER TABLE "kontaktanfragen" ADD COLUMN "art" text DEFAULT 'kontakt' NOT NULL;--> statement-breakpoint
ALTER TABLE "kontaktanfragen" ADD COLUMN "daten" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "kontaktanfragen" ADD COLUMN "status" text DEFAULT 'neu' NOT NULL;--> statement-breakpoint
ALTER TABLE "kontaktanfragen" ADD COLUMN "wiedervorlage" date;--> statement-breakpoint
ALTER TABLE "kontaktanfragen" ADD COLUMN "notiz" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "kontaktanfragen" ADD COLUMN "bearbeitet_am" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "kontaktanfragen" ADD COLUMN "bearbeitet_von_name" text;--> statement-breakpoint
CREATE INDEX "kontaktanfragen_status_idx" ON "kontaktanfragen" USING btree ("status","datum");--> statement-breakpoint
ALTER TABLE "kontaktanfragen" ADD CONSTRAINT "kontaktanfragen_art_check" CHECK ("art" in ('kontakt', 'rueckruf', 'musterpaket', 'partner'));--> statement-breakpoint
ALTER TABLE "kontaktanfragen" ADD CONSTRAINT "kontaktanfragen_status_check" CHECK ("status" in ('neu', 'in_bearbeitung', 'erledigt', 'abgelehnt'));