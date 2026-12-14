ALTER TABLE "documents" ADD COLUMN IF NOT EXISTS "yjs_state" text;--> statement-breakpoint
ALTER TABLE "documents" ADD COLUMN IF NOT EXISTS "yjs_version" integer DEFAULT 0 NOT NULL;