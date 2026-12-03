CREATE TABLE "mcp_tokens" (
	"id" text PRIMARY KEY NOT NULL,
	"client_id" text NOT NULL,
	"hash" text NOT NULL,
	"hint" text NOT NULL,
	"label" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_used_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "mcp_tokens_hash_unique" UNIQUE("hash")
);
--> statement-breakpoint
CREATE TABLE "relationships" (
	"id" text PRIMARY KEY NOT NULL,
	"from" text NOT NULL,
	"to" text NOT NULL,
	"type" text NOT NULL,
	"label" text NOT NULL,
	"source" text DEFAULT 'founder' NOT NULL,
	"source_run_id" text,
	"review" text DEFAULT 'accepted' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "agents" ALTER COLUMN "spent_mo" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "agents" ALTER COLUMN "runs30" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "agents" ALTER COLUMN "unassisted" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "ai_clients" ALTER COLUMN "fee" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "businesses" ALTER COLUMN "days_in_stage" SET DEFAULT 0;--> statement-breakpoint
ALTER TABLE "businesses" ALTER COLUMN "progress" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "businesses" ALTER COLUMN "budget" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "businesses" ALTER COLUMN "costs" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "businesses" ALTER COLUMN "founder_hours" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "businesses" ALTER COLUMN "growth" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "businesses" ALTER COLUMN "eng" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "businesses" ALTER COLUMN "sim" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "knowledge" ALTER COLUMN "source" SET DEFAULT 'founder';--> statement-breakpoint
ALTER TABLE "routines" ALTER COLUMN "last_run" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "agents" ADD COLUMN "state" text DEFAULT 'template' NOT NULL;--> statement-breakpoint
ALTER TABLE "agents" ADD COLUMN "suggested_by" text;--> statement-breakpoint
ALTER TABLE "ai_clients" ADD COLUMN "last_seen_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "businesses" ADD COLUMN "stage_since" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "businesses" ADD COLUMN "costs_basis" text;--> statement-breakpoint
ALTER TABLE "businesses" ADD COLUMN "source" text DEFAULT 'founder' NOT NULL;--> statement-breakpoint
ALTER TABLE "businesses" ADD COLUMN "source_run_id" text;--> statement-breakpoint
ALTER TABLE "businesses" ADD COLUMN "review" text DEFAULT 'accepted' NOT NULL;--> statement-breakpoint
ALTER TABLE "businesses" ADD COLUMN "created_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "entities" ADD COLUMN "source" text DEFAULT 'founder' NOT NULL;--> statement-breakpoint
ALTER TABLE "entities" ADD COLUMN "source_run_id" text;--> statement-breakpoint
ALTER TABLE "entities" ADD COLUMN "review" text DEFAULT 'accepted' NOT NULL;--> statement-breakpoint
ALTER TABLE "entities" ADD COLUMN "created_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "experiments" ADD COLUMN "source" text DEFAULT 'founder' NOT NULL;--> statement-breakpoint
ALTER TABLE "knowledge" ADD COLUMN "source_run_id" text;--> statement-breakpoint
ALTER TABLE "knowledge" ADD COLUMN "review" text DEFAULT 'accepted' NOT NULL;--> statement-breakpoint
ALTER TABLE "opportunities" ADD COLUMN "source" text DEFAULT 'founder' NOT NULL;--> statement-breakpoint
ALTER TABLE "opportunities" ADD COLUMN "source_run_id" text;--> statement-breakpoint
ALTER TABLE "playbooks" ADD COLUMN "state" text DEFAULT 'template' NOT NULL;--> statement-breakpoint
ALTER TABLE "playbooks" ADD COLUMN "suggested_by" text;--> statement-breakpoint
ALTER TABLE "policies" ADD COLUMN "state" text DEFAULT 'template' NOT NULL;--> statement-breakpoint
ALTER TABLE "policies" ADD COLUMN "suggested_by" text;--> statement-breakpoint
ALTER TABLE "routines" ADD COLUMN "state" text DEFAULT 'template' NOT NULL;--> statement-breakpoint
ALTER TABLE "routines" ADD COLUMN "suggested_by" text;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "mode" text DEFAULT 'live' NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "company_name" text;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "founder_name" text;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "brief" text;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "onboarding_step" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "onboarded_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "portfolio_budget" double precision;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "default_autonomy" integer DEFAULT 2 NOT NULL;--> statement-breakpoint
ALTER TABLE "shared_costs" ADD COLUMN "basis" text DEFAULT 'estimate' NOT NULL;--> statement-breakpoint
ALTER TABLE "shared_costs" ADD COLUMN "source" text DEFAULT 'founder' NOT NULL;