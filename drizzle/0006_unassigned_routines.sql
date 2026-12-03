ALTER TABLE "routines" ALTER COLUMN "client_id" DROP NOT NULL;--> statement-breakpoint
-- "Claude" used to mean Claude Code (its connect guide was the claude mcp add command). Claude Code is
-- now its own client and "Claude" means the Claude apps, so existing tokens, runs and adopted routines
-- move to Claude Code. Templates keep "claude": that is now the Claude apps, which can run scheduled tasks.
INSERT INTO "ai_clients" ("id", "sort_order", "name", "mark", "job", "scheduler", "trigger", "connect", "schedule", "fee", "default_scope", "caveat", "connected", "write", "last_seen_at")
SELECT 'claude-code', 1, 'Claude Code', 'CC', '', '', '', '', '', "fee", '', '', "connected", "write", "last_seen_at" FROM "ai_clients" WHERE "id" = 'claude'
ON CONFLICT ("id") DO NOTHING;--> statement-breakpoint
UPDATE "ai_clients" SET "last_seen_at" = NULL, "fee" = NULL WHERE "id" = 'claude';--> statement-breakpoint
UPDATE "mcp_tokens" SET "client_id" = 'claude-code', "label" = replace("label", 'Claude token', 'Claude Code token') WHERE "client_id" = 'claude';--> statement-breakpoint
UPDATE "routine_runs" SET "client_id" = 'claude-code' WHERE "client_id" = 'claude';--> statement-breakpoint
UPDATE "routines" SET "client_id" = 'claude-code' WHERE "client_id" = 'claude' AND ("state" = 'adopted' OR "id" = 'r-setup');
