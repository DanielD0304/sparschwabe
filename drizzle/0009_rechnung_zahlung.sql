-- Paket 12: Rechnungen (eingefroren, lückenlose Nummern über rechnungs_zaehler), Zahlungseingänge, abweichender Rechnungsempfänger.
-- Nur neue Tabellen und eine neue, leere Spalte – bestehende Daten bleiben unverändert.
CREATE TABLE "rechnungen" (
	"id" text PRIMARY KEY NOT NULL,
	"aktion_code" text NOT NULL,
	"art" text NOT NULL,
	"status" text NOT NULL,
	"nummer" text,
	"datum" date,
	"leistungsdatum" date NOT NULL,
	"faellig_am" date,
	"betrag" numeric(12, 2) NOT NULL,
	"inhalt" jsonb NOT NULL,
	"storno_von_id" text,
	"versendet_am" timestamp with time zone,
	"erstellt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "rechnungen_nummer_unique" UNIQUE("nummer"),
	CONSTRAINT "rechnungen_status_check" CHECK ("rechnungen"."status" in ('entwurf', 'gestellt', 'storniert')),
	CONSTRAINT "rechnungen_art_check" CHECK ("rechnungen"."art" in ('rechnung', 'storno')),
	CONSTRAINT "rechnungen_nummer_check" CHECK ("rechnungen"."status" = 'entwurf' or ("rechnungen"."nummer" is not null and "rechnungen"."datum" is not null))
);
--> statement-breakpoint
CREATE TABLE "rechnungs_zaehler" (
	"kreis" text PRIMARY KEY NOT NULL,
	"letzte" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "zahlungen" (
	"id" text PRIMARY KEY NOT NULL,
	"aktion_code" text NOT NULL,
	"betrag" numeric(12, 2) NOT NULL,
	"datum" date NOT NULL,
	"art" text NOT NULL,
	"notiz" text DEFAULT '' NOT NULL,
	"erfasst_von_id" text,
	"erfasst_von_name" text NOT NULL,
	"erstellt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "zahlungen_betrag_check" CHECK ("zahlungen"."betrag" > 0),
	CONSTRAINT "zahlungen_art_check" CHECK ("zahlungen"."art" in ('ueberweisung', 'bar'))
);
--> statement-breakpoint
ALTER TABLE "aktionen" ADD COLUMN "rechnungsempfaenger" jsonb;--> statement-breakpoint
ALTER TABLE "rechnungen" ADD CONSTRAINT "rechnungen_aktion_code_aktionen_code_fk" FOREIGN KEY ("aktion_code") REFERENCES "public"."aktionen"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rechnungen" ADD CONSTRAINT "rechnungen_storno_von_id_rechnungen_id_fk" FOREIGN KEY ("storno_von_id") REFERENCES "public"."rechnungen"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "zahlungen" ADD CONSTRAINT "zahlungen_aktion_code_aktionen_code_fk" FOREIGN KEY ("aktion_code") REFERENCES "public"."aktionen"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "zahlungen" ADD CONSTRAINT "zahlungen_erfasst_von_id_admin_nutzer_id_fk" FOREIGN KEY ("erfasst_von_id") REFERENCES "public"."admin_nutzer"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "rechnungen_aktion_idx" ON "rechnungen" USING btree ("aktion_code");--> statement-breakpoint
CREATE UNIQUE INDEX "rechnungen_offen_uidx" ON "rechnungen" USING btree ("aktion_code") WHERE "rechnungen"."art" = 'rechnung' and "rechnungen"."status" in ('entwurf', 'gestellt');--> statement-breakpoint
CREATE INDEX "zahlungen_aktion_idx" ON "zahlungen" USING btree ("aktion_code");