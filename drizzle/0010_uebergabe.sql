-- Paket 13: Übergabeliste – Zeitpunkte „übergeben“ und „kassiert“ je Bestellung. Nur neue, leere Spalten; bestehende Daten bleiben unverändert.
ALTER TABLE "bestellungen" ADD COLUMN "uebergeben_am" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "bestellungen" ADD COLUMN "kassiert_am" timestamp with time zone;