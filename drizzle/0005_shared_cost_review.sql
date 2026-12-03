ALTER TABLE "shared_costs" ADD COLUMN "source_run_id" text;--> statement-breakpoint
ALTER TABLE "shared_costs" ADD COLUMN "review" text DEFAULT 'accepted' NOT NULL;