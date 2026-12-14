CREATE TABLE IF NOT EXISTS "card_recurrences" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"board_id" uuid NOT NULL,
	"card_id" uuid NOT NULL,
	"target_list_id" uuid,
	"trigger_type" varchar(24) NOT NULL,
	"cadence" varchar(24) NOT NULL,
	"interval_days" integer DEFAULT 7 NOT NULL,
	"day_of_week" integer,
	"day_of_month" integer,
	"due_days_offset" integer,
	"next_run_at" timestamp,
	"last_triggered_at" timestamp,
	"occurrences_count" integer DEFAULT 0 NOT NULL,
	"is_enabled" boolean DEFAULT true NOT NULL,
	"created_by" uuid,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"deleted_at" timestamp
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "card_recurrences" ADD CONSTRAINT "card_recurrences_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "card_recurrences" ADD CONSTRAINT "card_recurrences_board_id_boards_id_fk" FOREIGN KEY ("board_id") REFERENCES "public"."boards"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "card_recurrences" ADD CONSTRAINT "card_recurrences_card_id_cards_id_fk" FOREIGN KEY ("card_id") REFERENCES "public"."cards"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "card_recurrences" ADD CONSTRAINT "card_recurrences_target_list_id_lists_id_fk" FOREIGN KEY ("target_list_id") REFERENCES "public"."lists"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "card_recurrences" ADD CONSTRAINT "card_recurrences_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "card_recurrences_card_idx" ON "card_recurrences" USING btree ("card_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "card_recurrences_due_idx" ON "card_recurrences" USING btree ("is_enabled","trigger_type","next_run_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "card_recurrences_org_board_idx" ON "card_recurrences" USING btree ("organization_id","board_id");