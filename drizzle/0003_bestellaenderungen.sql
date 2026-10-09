-- Änderungsprotokoll je Bestellung (Paket 04). Bestehende Bestellungen starten mit leerem Protokoll.
ALTER TABLE "bestellungen" ADD COLUMN "aenderungen" jsonb DEFAULT '[]'::jsonb NOT NULL;