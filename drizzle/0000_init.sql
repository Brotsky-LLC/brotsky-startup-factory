CREATE TABLE "activity" (
	"seq" bigserial PRIMARY KEY NOT NULL,
	"id" text NOT NULL,
	"time" text NOT NULL,
	"agent_id" text NOT NULL,
	"biz" text NOT NULL,
	"text" text NOT NULL,
	"kind" text NOT NULL,
	"simulated" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "activity_id_unique" UNIQUE("id")
);
--> statement-breakpoint
CREATE TABLE "agents" (
	"id" text PRIMARY KEY NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"role" text NOT NULL,
	"tier" text NOT NULL,
	"reports_to" text NOT NULL,
	"shared" boolean NOT NULL,
	"businesses" jsonb NOT NULL,
	"responsibilities" jsonb NOT NULL,
	"objective" text NOT NULL,
	"tools" jsonb NOT NULL,
	"mcp" jsonb NOT NULL,
	"autonomy" integer NOT NULL,
	"spend_limit" double precision NOT NULL,
	"spent_mo" double precision NOT NULL,
	"runs30" integer NOT NULL,
	"unassisted" integer NOT NULL,
	"permissions" jsonb NOT NULL,
	"approval_rules" jsonb NOT NULL,
	"escalation" jsonb NOT NULL,
	"status" text NOT NULL,
	"client_id" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ai_clients" (
	"id" text PRIMARY KEY NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"name" text NOT NULL,
	"mark" text NOT NULL,
	"job" text NOT NULL,
	"scheduler" text NOT NULL,
	"trigger" text NOT NULL,
	"connect" text NOT NULL,
	"schedule" text NOT NULL,
	"fee" double precision NOT NULL,
	"default_scope" text NOT NULL,
	"caveat" text NOT NULL,
	"connected" boolean DEFAULT true NOT NULL,
	"write" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "approvals" (
	"id" text PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"type" text NOT NULL,
	"agent_id" text NOT NULL,
	"biz" text NOT NULL,
	"rationale" text NOT NULL,
	"evidence" jsonb NOT NULL,
	"cost" double precision NOT NULL,
	"benefit" text NOT NULL,
	"risks" jsonb NOT NULL,
	"alternatives" jsonb NOT NULL,
	"no_action" text NOT NULL,
	"priority" text NOT NULL,
	"status" text NOT NULL,
	"note" text,
	"age" text NOT NULL,
	"rollback" text,
	"simulated" boolean DEFAULT false NOT NULL,
	"source" text DEFAULT 'seed' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audit_log" (
	"seq" bigserial PRIMARY KEY NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"time" text NOT NULL,
	"actor" text NOT NULL,
	"kind" text NOT NULL,
	"text" text NOT NULL,
	"tool" text,
	"run_id" text,
	"routine_id" text,
	"args" jsonb,
	"outcome" text DEFAULT 'recorded' NOT NULL,
	"reason" text
);
--> statement-breakpoint
CREATE TABLE "businesses" (
	"id" text PRIMARY KEY NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"name" text NOT NULL,
	"kind" text NOT NULL,
	"url" text,
	"mark" text NOT NULL,
	"hue" integer NOT NULL,
	"tagline" text NOT NULL,
	"description" text NOT NULL,
	"ecosystem_role" text NOT NULL,
	"stage" text NOT NULL,
	"days_in_stage" integer NOT NULL,
	"progress" integer NOT NULL,
	"autonomy" integer NOT NULL,
	"health" text NOT NULL,
	"review_class" text NOT NULL,
	"budget" double precision NOT NULL,
	"costs" jsonb NOT NULL,
	"revenue_connected" boolean NOT NULL,
	"mrr" double precision,
	"customers" integer,
	"founder_hours" real NOT NULL,
	"agent_ids" jsonb NOT NULL,
	"blockers" jsonb NOT NULL,
	"next_action" text NOT NULL,
	"age_days" integer,
	"objectives" jsonb NOT NULL,
	"risks" jsonb NOT NULL,
	"growth" jsonb NOT NULL,
	"eng" jsonb NOT NULL,
	"sim" jsonb NOT NULL,
	"simulated" boolean DEFAULT false NOT NULL,
	"internal_savings_hrs" real
);
--> statement-breakpoint
CREATE TABLE "cost_entries" (
	"seq" bigserial PRIMARY KEY NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"biz" text NOT NULL,
	"category" text NOT NULL,
	"amount" double precision NOT NULL,
	"basis" text NOT NULL,
	"note" text,
	"source" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "data_domains" (
	"id" text PRIMARY KEY NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"name" text NOT NULL,
	"holds" text NOT NULL,
	"page" text NOT NULL,
	"never" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "entities" (
	"id" text PRIMARY KEY NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"name" text NOT NULL,
	"kind" text NOT NULL,
	"url" text,
	"mark" text NOT NULL,
	"hue" integer NOT NULL,
	"tagline" text NOT NULL,
	"description" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "experiments" (
	"id" text PRIMARY KEY NOT NULL,
	"biz" text NOT NULL,
	"name" text NOT NULL,
	"channel" text NOT NULL,
	"hypothesis" text NOT NULL,
	"budget" double precision NOT NULL,
	"spent" double precision NOT NULL,
	"success" text NOT NULL,
	"status" text NOT NULL,
	"leads" integer NOT NULL,
	"signups" integer NOT NULL,
	"paid" integer,
	"recommendation" text,
	"result" text,
	"agent_id" text NOT NULL,
	"simulated" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "factory_tools" (
	"name" text PRIMARY KEY NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"domain" text NOT NULL,
	"mode" text NOT NULL,
	"min" integer NOT NULL,
	"does" text NOT NULL,
	"rule" text
);
--> statement-breakpoint
CREATE TABLE "history" (
	"metric" text PRIMARY KEY NOT NULL,
	"months" jsonb NOT NULL,
	"values" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "integrations" (
	"id" text PRIMARY KEY NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"name" text NOT NULL,
	"category" text NOT NULL,
	"status" text NOT NULL,
	"capabilities" jsonb NOT NULL,
	"businesses" text NOT NULL,
	"last_sync" text NOT NULL,
	"permissions" text NOT NULL,
	"recent" text NOT NULL,
	"internal" boolean DEFAULT false NOT NULL,
	"url" text
);
--> statement-breakpoint
CREATE TABLE "knowledge" (
	"id" text PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"type" text NOT NULL,
	"biz" text NOT NULL,
	"date" text NOT NULL,
	"summary" text NOT NULL,
	"body" text NOT NULL,
	"tags" jsonb NOT NULL,
	"used_by" integer NOT NULL,
	"source" text DEFAULT 'seed' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mcp_servers" (
	"id" text PRIMARY KEY NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"name" text NOT NULL,
	"transport" text NOT NULL,
	"status" text NOT NULL,
	"credential" text NOT NULL,
	"tools" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notes" (
	"seq" bigserial PRIMARY KEY NOT NULL,
	"id" text NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"page" text,
	"time" text NOT NULL,
	"read" boolean DEFAULT false NOT NULL,
	"tone" text NOT NULL,
	CONSTRAINT "notes_id_unique" UNIQUE("id")
);
--> statement-breakpoint
CREATE TABLE "opportunities" (
	"id" text PRIMARY KEY NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"name" text NOT NULL,
	"concept" text NOT NULL,
	"problem" text NOT NULL,
	"icp" text NOT NULL,
	"signal" text NOT NULL,
	"scores" jsonb NOT NULL,
	"demand" jsonb NOT NULL,
	"competitors" jsonb NOT NULL,
	"wtp" jsonb NOT NULL,
	"pricing" text NOT NULL,
	"market" jsonb NOT NULL,
	"acquisition" jsonb NOT NULL,
	"dev_effort" text NOT NULL,
	"op_cost" text NOT NULL,
	"maintenance" text NOT NULL,
	"reuse" jsonb NOT NULL,
	"ecosystem" jsonb NOT NULL,
	"risks" jsonb NOT NULL,
	"experiment" jsonb NOT NULL,
	"status" text NOT NULL,
	"depth" text NOT NULL,
	"week" integer NOT NULL,
	"biz_id" text,
	"idea_of_week" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "playbooks" (
	"id" text PRIMARY KEY NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"name" text NOT NULL,
	"category" text NOT NULL,
	"version" text NOT NULL,
	"description" text NOT NULL,
	"inputs" jsonb NOT NULL,
	"steps" jsonb NOT NULL,
	"success" jsonb NOT NULL,
	"failure" text NOT NULL,
	"retry" text NOT NULL,
	"runs" jsonb NOT NULL,
	"lessons" jsonb NOT NULL,
	"autonomy" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "policies" (
	"id" text PRIMARY KEY NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"name" text NOT NULL,
	"rule" text NOT NULL,
	"limit" double precision,
	"unit" text,
	"enabled" boolean NOT NULL,
	"handled" integer NOT NULL,
	"locked" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reference_data" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL,
	"note" text
);
--> statement-breakpoint
CREATE TABLE "remediations" (
	"id" text PRIMARY KEY NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"biz" text NOT NULL,
	"type" text NOT NULL,
	"issue" text NOT NULL,
	"ref" text NOT NULL,
	"status" text NOT NULL,
	"dispatched_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "routine_run_steps" (
	"seq" bigserial PRIMARY KEY NOT NULL,
	"run_id" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"text" text NOT NULL,
	"kind" text DEFAULT 'info' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "routine_runs" (
	"id" text PRIMARY KEY NOT NULL,
	"routine_id" text NOT NULL,
	"client_id" text NOT NULL,
	"autonomy" integer NOT NULL,
	"allowed_tools" jsonb NOT NULL,
	"status" text NOT NULL,
	"summary" text,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "routines" (
	"id" text PRIMARY KEY NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"name" text NOT NULL,
	"schedule" text NOT NULL,
	"trigger" text NOT NULL,
	"condition" text NOT NULL,
	"agent_id" text NOT NULL,
	"budget" double precision NOT NULL,
	"autonomy" integer NOT NULL,
	"enabled" boolean NOT NULL,
	"last_run" text NOT NULL,
	"next_run" text NOT NULL,
	"notify" text NOT NULL,
	"scope" text NOT NULL,
	"client_id" text NOT NULL,
	"setup_done" boolean DEFAULT false NOT NULL,
	"spec" jsonb
);
--> statement-breakpoint
CREATE TABLE "settings" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"emergency_stop" boolean DEFAULT false NOT NULL,
	"sim_step" integer DEFAULT 0 NOT NULL,
	"validation_reviewed" boolean DEFAULT false NOT NULL,
	"version" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "shared_costs" (
	"id" text PRIMARY KEY NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"name" text NOT NULL,
	"category" text NOT NULL,
	"amount" double precision NOT NULL
);
--> statement-breakpoint
CREATE TABLE "stage_configs" (
	"stage" text PRIMARY KEY NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"entry" jsonb NOT NULL,
	"exit" jsonb NOT NULL,
	"approvals" jsonb NOT NULL,
	"playbooks" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "weekly_archive" (
	"week" integer PRIMARY KEY NOT NULL,
	"date" text NOT NULL,
	"idea" text NOT NULL,
	"opp_id" text,
	"score" integer NOT NULL,
	"recommendation" text NOT NULL,
	"decision" text NOT NULL,
	"experiment" text NOT NULL,
	"budget" double precision NOT NULL,
	"spent" double precision,
	"outcome" text NOT NULL,
	"lesson" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "workflow_runs" (
	"id" text PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"biz_id" text NOT NULL,
	"title" text NOT NULL,
	"tasks" jsonb NOT NULL,
	"state" jsonb NOT NULL,
	"logs" jsonb NOT NULL,
	"status" text NOT NULL,
	"cost" double precision DEFAULT 0 NOT NULL,
	"ticks" integer DEFAULT 0 NOT NULL,
	"simulated" boolean DEFAULT true NOT NULL,
	"playbook_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ticked_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "workflow_templates" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"tasks" jsonb NOT NULL
);
--> statement-breakpoint
CREATE INDEX "audit_log_kind_idx" ON "audit_log" USING btree ("kind","seq");--> statement-breakpoint
CREATE INDEX "routine_run_steps_run_idx" ON "routine_run_steps" USING btree ("run_id");