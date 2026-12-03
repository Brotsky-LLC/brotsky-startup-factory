ALTER TABLE "audit_log" ADD COLUMN "user_id" text;--> statement-breakpoint
ALTER TABLE "businesses" ADD COLUMN "created_by" text;--> statement-breakpoint
ALTER TABLE "entities" ADD COLUMN "created_by" text;--> statement-breakpoint
ALTER TABLE "knowledge" ADD COLUMN "created_by" text;--> statement-breakpoint
ALTER TABLE "opportunities" ADD COLUMN "created_by" text;--> statement-breakpoint
ALTER TABLE "relationships" ADD COLUMN "created_by" text;--> statement-breakpoint
ALTER TABLE "shared_costs" ADD COLUMN "created_by" text;