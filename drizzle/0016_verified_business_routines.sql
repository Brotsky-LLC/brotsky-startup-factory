DROP INDEX "routine_runs_one_open";--> statement-breakpoint
ALTER TABLE "routine_runs" ADD COLUMN "trigger_source" text;--> statement-breakpoint
ALTER TABLE "routine_runs" ADD COLUMN "pr_event" jsonb;--> statement-breakpoint
ALTER TABLE "routine_runs" ADD COLUMN "pr_event_key" text;--> statement-breakpoint
ALTER TABLE "routines" ADD COLUMN "business_checks" jsonb;--> statement-breakpoint
ALTER TABLE "routines" ADD COLUMN "business_checks_active" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "runner_checkins" ADD COLUMN "routine_ids" jsonb;--> statement-breakpoint
CREATE UNIQUE INDEX "routine_runs_one_open_pr" ON "routine_runs" USING btree ("routine_id",("pr_event"->>'repository'),("pr_event"->>'number')) WHERE "routine_runs"."status" = 'running' AND "routine_runs"."pr_event" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "routine_runs_event_idx" ON "routine_runs" USING btree ("routine_id","pr_event_key") WHERE "routine_runs"."pr_event_key" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "routines_one_consolidated_subject" ON "routines" USING btree (("spec" #>> '{subject,id}')) WHERE "routines"."state" = 'adopted' AND "routines"."business_checks_active" = true;--> statement-breakpoint
CREATE UNIQUE INDEX "routine_runs_one_open" ON "routine_runs" USING btree ("routine_id") WHERE "routine_runs"."status" = 'running' AND "routine_runs"."pr_event" IS NULL;