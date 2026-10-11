-- Empfehlungsprogramm (Werbeprämie): werbende Personen, Prämien je abgeschlossener Aktion, Verweis der Aktion auf die werbende Person.
-- Nur neue Tabellen und eine neue, leere Spalte; bestehende Daten bleiben unverändert.
CREATE TABLE "praemien" (
	"id" text PRIMARY KEY NOT NULL,
	"werbende_id" text NOT NULL,
	"aktion_code" text NOT NULL,
	"betrag" numeric(12, 2) NOT NULL,
	"verdient_am" timestamp with time zone DEFAULT now() NOT NULL,
	"ausgezahlt_am" date,
	"auszahlung_art" text,
	"ausgezahlt_von_id" text,
	"ausgezahlt_von_name" text,
	CONSTRAINT "praemien_aktion_code_unique" UNIQUE("aktion_code"),
	CONSTRAINT "praemien_betrag_check" CHECK ("praemien"."betrag" > 0),
	CONSTRAINT "praemien_art_check" CHECK ("praemien"."auszahlung_art" is null or "praemien"."auszahlung_art" in ('ueberweisung', 'bar'))
);
--> statement-breakpoint
CREATE TABLE "werbende" (
	"id" text PRIMARY KEY NOT NULL,
	"code" text NOT NULL,
	"status_token" text NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"volljaehrig_bestaetigt_am" timestamp with time zone NOT NULL,
	"erstellt" timestamp with time zone DEFAULT now() NOT NULL,
	"anonymisiert_am" timestamp with time zone,
	CONSTRAINT "werbende_code_unique" UNIQUE("code"),
	CONSTRAINT "werbende_status_token_unique" UNIQUE("status_token")
);
--> statement-breakpoint
ALTER TABLE "aktionen" ADD COLUMN "werbende_id" text;--> statement-breakpoint
ALTER TABLE "praemien" ADD CONSTRAINT "praemien_werbende_id_werbende_id_fk" FOREIGN KEY ("werbende_id") REFERENCES "public"."werbende"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "praemien" ADD CONSTRAINT "praemien_aktion_code_aktionen_code_fk" FOREIGN KEY ("aktion_code") REFERENCES "public"."aktionen"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "praemien" ADD CONSTRAINT "praemien_ausgezahlt_von_id_admin_nutzer_id_fk" FOREIGN KEY ("ausgezahlt_von_id") REFERENCES "public"."admin_nutzer"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "praemien_werbende_idx" ON "praemien" USING btree ("werbende_id");--> statement-breakpoint
CREATE UNIQUE INDEX "werbende_email_uidx" ON "werbende" USING btree (lower("email")) WHERE "werbende"."email" <> '';--> statement-breakpoint
ALTER TABLE "aktionen" ADD CONSTRAINT "aktionen_werbende_id_werbende_id_fk" FOREIGN KEY ("werbende_id") REFERENCES "public"."werbende"("id") ON DELETE set null ON UPDATE no action;