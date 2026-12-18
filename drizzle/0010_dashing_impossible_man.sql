CREATE TABLE "cycle_notes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"period_id" uuid NOT NULL,
	"panel_id" uuid NOT NULL,
	"author_user_id" uuid NOT NULL,
	"body" text,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "cycle_periods" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"panel_id" uuid NOT NULL,
	"started_on" date NOT NULL,
	"ended_on" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "cycle_notes" ADD CONSTRAINT "cycle_notes_period_id_cycle_periods_id_fk" FOREIGN KEY ("period_id") REFERENCES "public"."cycle_periods"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cycle_notes" ADD CONSTRAINT "cycle_notes_panel_id_panels_id_fk" FOREIGN KEY ("panel_id") REFERENCES "public"."panels"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cycle_notes" ADD CONSTRAINT "cycle_notes_author_user_id_users_id_fk" FOREIGN KEY ("author_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "cycle_periods" ADD CONSTRAINT "cycle_periods_panel_id_panels_id_fk" FOREIGN KEY ("panel_id") REFERENCES "public"."panels"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "cycle_note_period_idx" ON "cycle_notes" USING btree ("period_id","created_at");--> statement-breakpoint
CREATE INDEX "cycle_panel_idx" ON "cycle_periods" USING btree ("panel_id","started_on");