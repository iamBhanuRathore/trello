ALTER TABLE "documents" ADD COLUMN "yjs_state" text;--> statement-breakpoint
ALTER TABLE "documents" ADD COLUMN "yjs_version" integer DEFAULT 0 NOT NULL;