ALTER TABLE "ai_client_accounts" ADD COLUMN "email" text;--> statement-breakpoint
ALTER TABLE "ai_client_accounts" ADD COLUMN "plan" text;--> statement-breakpoint
ALTER TABLE "ai_client_accounts" ADD COLUMN "fee" double precision;--> statement-breakpoint
ALTER TABLE "ai_clients" ADD COLUMN "email" text;--> statement-breakpoint
ALTER TABLE "ai_clients" ADD COLUMN "plan" text;