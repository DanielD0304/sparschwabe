-- Paket 16: Protokoll der Mails (ohne Empfängeradresse und Inhalt) für den Bereich „Betrieb“. Nur neue Tabelle, bestehende Daten bleiben unverändert.
CREATE TABLE "mail_log" (
	"id" text PRIMARY KEY NOT NULL,
	"zeitpunkt" timestamp with time zone DEFAULT now() NOT NULL,
	"art" text NOT NULL,
	"empfaenger" text NOT NULL,
	"betreff" text NOT NULL,
	"status" text NOT NULL,
	"umgeleitet" boolean DEFAULT false NOT NULL,
	"fehler" text,
	"aktion_code" text,
	CONSTRAINT "mail_log_status_check" CHECK ("mail_log"."status" in ('versendet', 'postausgang', 'fehler', 'unterdrueckt'))
);
--> statement-breakpoint
CREATE INDEX "mail_log_zeitpunkt_idx" ON "mail_log" USING btree ("zeitpunkt");--> statement-breakpoint
CREATE INDEX "mail_log_status_idx" ON "mail_log" USING btree ("status","zeitpunkt");