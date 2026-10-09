-- Paket 10: Aktionsstatus. Bestehende Status (vorbereitung, laufend, abgeschlossen) bleiben gültig; Bestellschluss ergibt sich aus dem Datum.
CREATE TABLE "aktion_notizen" (
	"id" text PRIMARY KEY NOT NULL,
	"aktion_code" text NOT NULL,
	"typ" text NOT NULL,
	"text" text NOT NULL,
	"zeitpunkt" timestamp with time zone DEFAULT now() NOT NULL,
	"autor_id" text,
	"autor_name" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "admin_nutzer" ADD COLUMN "telefon" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "aktionen" ADD COLUMN "ansprechpartner_id" text;--> statement-breakpoint
ALTER TABLE "aktionen" ADD COLUMN "liefertermin" date;--> statement-breakpoint
ALTER TABLE "aktionen" ADD COLUMN "verlaengert_am" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "aktion_notizen" ADD CONSTRAINT "aktion_notizen_aktion_code_aktionen_code_fk" FOREIGN KEY ("aktion_code") REFERENCES "public"."aktionen"("code") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "aktion_notizen" ADD CONSTRAINT "aktion_notizen_autor_id_admin_nutzer_id_fk" FOREIGN KEY ("autor_id") REFERENCES "public"."admin_nutzer"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "aktion_notizen_aktion_idx" ON "aktion_notizen" USING btree ("aktion_code","zeitpunkt");--> statement-breakpoint
ALTER TABLE "aktionen" ADD CONSTRAINT "aktionen_ansprechpartner_id_admin_nutzer_id_fk" FOREIGN KEY ("ansprechpartner_id") REFERENCES "public"."admin_nutzer"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "aktionen" ADD CONSTRAINT "aktionen_status_check" CHECK (status in ('vorbereitung', 'laufend', 'bestellschluss', 'eingekauft', 'geliefert', 'bezahlt', 'abgeschlossen', 'storniert', 'pausiert'));