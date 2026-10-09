-- Paket 11: Lieferadresse der Kontaktperson (bestehende Aktionen: leer, Erinnerung bzw. Eingabe im Dashboard).
ALTER TABLE "aktionen" ADD COLUMN "lieferadresse" jsonb;--> statement-breakpoint
ALTER TABLE "aktionen" ADD COLUMN "lieferadresse_erinnert_am" timestamp with time zone;