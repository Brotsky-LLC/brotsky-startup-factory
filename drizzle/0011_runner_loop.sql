CREATE TABLE "runner_checkins" (
	"seq" bigserial PRIMARY KEY NOT NULL,
	"client_id" text NOT NULL,
	"account_id" text,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"due_count" integer NOT NULL,
	"open_count" integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE "routine_runs" ADD COLUMN "state" text;--> statement-breakpoint
ALTER TABLE "routine_runs" ADD COLUMN "current_step" text;--> statement-breakpoint
ALTER TABLE "routine_runs" ADD COLUMN "progress" integer;--> statement-breakpoint
ALTER TABLE "routine_runs" ADD COLUMN "blocked_on" text;--> statement-breakpoint
ALTER TABLE "routine_runs" ADD COLUMN "needs" text;--> statement-breakpoint
ALTER TABLE "routine_runs" ADD COLUMN "status_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "routine_runs" ADD COLUMN "lease_expires_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "routine_runs" ADD COLUMN "due_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "routine_runs" ADD COLUMN "outcome" text;--> statement-breakpoint
ALTER TABLE "routine_runs" ADD COLUMN "next_note" text;--> statement-breakpoint
ALTER TABLE "routine_runs" ADD COLUMN "routine_version" integer;--> statement-breakpoint
ALTER TABLE "routines" ADD COLUMN "next_due_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "routines" ADD COLUMN "last_run_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "routines" ADD COLUMN "last_outcome" text;--> statement-breakpoint
ALTER TABLE "routines" ADD COLUMN "max_minutes" integer DEFAULT 45 NOT NULL;--> statement-breakpoint
ALTER TABLE "routines" ADD COLUMN "priority" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "routines" ADD COLUMN "version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
CREATE INDEX "runner_checkins_client_idx" ON "runner_checkins" USING btree ("client_id","at");--> statement-breakpoint
-- Runs opened before leases existed: give each a lease from its start, and keep only the newest open run
-- per routine (older duplicates are marked abandoned) so the one-open-run index below can be created.
UPDATE "routine_runs" SET "state" = 'working', "lease_expires_at" = "started_at" + interval '45 minutes' WHERE "status" = 'running';--> statement-breakpoint
UPDATE "routine_runs" r SET "status" = 'abandoned', "state" = NULL, "finished_at" = now()
WHERE r."status" = 'running' AND EXISTS (SELECT 1 FROM "routine_runs" n WHERE n."routine_id" = r."routine_id" AND n."status" = 'running' AND (n."started_at", n."id") > (r."started_at", r."id"));--> statement-breakpoint
-- Last run per routine, from history.
UPDATE "routines" SET "last_run_at" = x."at" FROM (SELECT "routine_id", max(coalesce("finished_at", "started_at")) AS "at" FROM "routine_runs" GROUP BY "routine_id") x WHERE x."routine_id" = "routines"."id";--> statement-breakpoint
CREATE UNIQUE INDEX "routine_runs_one_open" ON "routine_runs" USING btree ("routine_id") WHERE "routine_runs"."status" = 'running';--> statement-breakpoint
CREATE INDEX "routine_runs_routine_idx" ON "routine_runs" USING btree ("routine_id","started_at");--> statement-breakpoint
CREATE INDEX "routines_next_due_idx" ON "routines" USING btree ("next_due_at");