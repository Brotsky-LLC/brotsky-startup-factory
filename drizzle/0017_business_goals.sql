CREATE TABLE "business_goal_cycles" (
	"run_id" text PRIMARY KEY NOT NULL,
	"business_id" text NOT NULL,
	"revision" integer NOT NULL,
	"prior_run_id" text,
	"summary" text NOT NULL,
	"next_action" text NOT NULL,
	"draft" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "business_goals" (
	"business_id" text PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"offer" text NOT NULL,
	"metric_label" text NOT NULL,
	"target_value" double precision NOT NULL,
	"deadline" date NOT NULL,
	"check_id" text,
	"sources" jsonb NOT NULL,
	"allow_internal_draft" boolean DEFAULT false NOT NULL,
	"baseline" jsonb,
	"latest" jsonb,
	"status" text DEFAULT 'draft' NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "business_goals_status" CHECK ("business_goals"."status" IN ('draft', 'active', 'paused')),
	CONSTRAINT "business_goals_active_check" CHECK ("business_goals"."status" <> 'active' OR "business_goals"."check_id" IS NOT NULL),
	CONSTRAINT "business_goals_revision" CHECK ("business_goals"."revision" > 0)
);
--> statement-breakpoint
ALTER TABLE "business_goal_cycles" ADD CONSTRAINT "business_goal_cycles_run_id_routine_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."routine_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_goal_cycles" ADD CONSTRAINT "business_goal_cycles_business_id_business_goals_business_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."business_goals"("business_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_goal_cycles" ADD CONSTRAINT "business_goal_cycles_prior_run_id_routine_runs_id_fk" FOREIGN KEY ("prior_run_id") REFERENCES "public"."routine_runs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "business_goals" ADD CONSTRAINT "business_goals_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "business_goal_cycles_business_idx" ON "business_goal_cycles" USING btree ("business_id","created_at");