CREATE TABLE "admin_anmeldelinks" (
	"hash" text PRIMARY KEY NOT NULL,
	"nutzer_id" text NOT NULL,
	"ablauf" timestamp with time zone NOT NULL,
	"verwendet_am" timestamp with time zone,
	"erstellt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "admin_nutzer" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"rolle" text NOT NULL,
	"aktiv" boolean DEFAULT true NOT NULL,
	"erstellt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "admin_sitzungen" (
	"hash" text PRIMARY KEY NOT NULL,
	"nutzer_id" text NOT NULL,
	"ablauf" timestamp with time zone NOT NULL,
	"erstellt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "protokoll" (
	"id" text PRIMARY KEY NOT NULL,
	"zeitpunkt" timestamp with time zone DEFAULT now() NOT NULL,
	"nutzer_id" text,
	"nutzer_name" text NOT NULL,
	"aktion" text NOT NULL,
	"aktion_code" text,
	"datensatz" text,
	"details" jsonb DEFAULT '{}'::jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "admin_anmeldelinks" ADD CONSTRAINT "admin_anmeldelinks_nutzer_id_admin_nutzer_id_fk" FOREIGN KEY ("nutzer_id") REFERENCES "public"."admin_nutzer"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admin_sitzungen" ADD CONSTRAINT "admin_sitzungen_nutzer_id_admin_nutzer_id_fk" FOREIGN KEY ("nutzer_id") REFERENCES "public"."admin_nutzer"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "protokoll" ADD CONSTRAINT "protokoll_nutzer_id_admin_nutzer_id_fk" FOREIGN KEY ("nutzer_id") REFERENCES "public"."admin_nutzer"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "admin_anmeldelinks_ablauf_idx" ON "admin_anmeldelinks" USING btree ("ablauf");--> statement-breakpoint
CREATE UNIQUE INDEX "admin_nutzer_email_uidx" ON "admin_nutzer" USING btree (lower("email"));--> statement-breakpoint
CREATE INDEX "admin_sitzungen_nutzer_idx" ON "admin_sitzungen" USING btree ("nutzer_id");--> statement-breakpoint
CREATE INDEX "admin_sitzungen_ablauf_idx" ON "admin_sitzungen" USING btree ("ablauf");--> statement-breakpoint
CREATE INDEX "protokoll_zeitpunkt_idx" ON "protokoll" USING btree ("zeitpunkt");--> statement-breakpoint
CREATE INDEX "protokoll_nutzer_idx" ON "protokoll" USING btree ("nutzer_id");--> statement-breakpoint
CREATE INDEX "protokoll_aktion_idx" ON "protokoll" USING btree ("aktion");