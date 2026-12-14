ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "two_factor_pending_secret" varchar(255);--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "two_factor_recovery_hashes" jsonb;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "two_factor_last_step" bigint;