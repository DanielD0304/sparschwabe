CREATE TABLE "aktionen" (
	"code" text PRIMARY KEY NOT NULL,
	"verwaltungs_token" text NOT NULL,
	"gruppenname" text NOT NULL,
	"typ" text NOT NULL,
	"plz" text NOT NULL,
	"projekt" text NOT NULL,
	"zielbetrag" integer NOT NULL,
	"teilnehmer_geplant" integer DEFAULT 0 NOT NULL,
	"status" text NOT NULL,
	"start_datum" timestamp with time zone NOT NULL,
	"end_datum" timestamp with time zone NOT NULL,
	"kontakt" jsonb NOT NULL,
	"weg_wahl" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"erstellt" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "aktionen_verwaltungs_token_unique" UNIQUE("verwaltungs_token")
);
--> statement-breakpoint
CREATE TABLE "bestellungen" (
	"id" text PRIMARY KEY NOT NULL,
	"aktion_code" text NOT NULL,
	"teilnehmer_id" text,
	"besteller" jsonb NOT NULL,
	"positionen" jsonb NOT NULL,
	"quelle" text NOT NULL,
	"datum" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "kampagnen" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"beschreibung" text DEFAULT '' NOT NULL,
	"start" timestamp with time zone NOT NULL,
	"ende" timestamp with time zone NOT NULL,
	"aktiv" boolean DEFAULT true NOT NULL,
	"stufen" jsonb NOT NULL,
	"ziel" jsonb NOT NULL,
	"marge_pro_artikel" real NOT NULL,
	"budget_anteil" real NOT NULL,
	"top_verkaeufer" jsonb
);
--> statement-breakpoint
CREATE TABLE "kontaktanfragen" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"gruppe" text DEFAULT '' NOT NULL,
	"nachricht" text NOT NULL,
	"datum" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "teilnehmer" (
	"id" text PRIMARY KEY NOT NULL,
	"aktion_code" text NOT NULL,
	"name" text NOT NULL,
	"erstellt" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "bestellungen" ADD CONSTRAINT "bestellungen_aktion_code_aktionen_code_fk" FOREIGN KEY ("aktion_code") REFERENCES "public"."aktionen"("code") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bestellungen" ADD CONSTRAINT "bestellungen_teilnehmer_id_teilnehmer_id_fk" FOREIGN KEY ("teilnehmer_id") REFERENCES "public"."teilnehmer"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "teilnehmer" ADD CONSTRAINT "teilnehmer_aktion_code_aktionen_code_fk" FOREIGN KEY ("aktion_code") REFERENCES "public"."aktionen"("code") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "bestellungen_aktion_idx" ON "bestellungen" USING btree ("aktion_code");--> statement-breakpoint
CREATE INDEX "teilnehmer_aktion_idx" ON "teilnehmer" USING btree ("aktion_code");