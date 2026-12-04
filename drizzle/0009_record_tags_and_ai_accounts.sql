CREATE TABLE "ai_client_accounts" (
	"id" text PRIMARY KEY NOT NULL,
	"client_id" text NOT NULL,
	"name" text NOT NULL,
	"connected" boolean DEFAULT true NOT NULL,
	"write" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "record_tags" (
	"record_kind" text NOT NULL,
	"record_id" text NOT NULL,
	"tags" jsonb NOT NULL,
	CONSTRAINT "record_tags_record_kind_record_id_pk" PRIMARY KEY("record_kind","record_id")
);
--> statement-breakpoint
ALTER TABLE "audit_log" ADD COLUMN "account_id" text;--> statement-breakpoint
ALTER TABLE "mcp_tokens" ADD COLUMN "account_id" text;--> statement-breakpoint
ALTER TABLE "routine_runs" ADD COLUMN "account_id" text;--> statement-breakpoint
ALTER TABLE "routines" ADD COLUMN "account_id" text;--> statement-breakpoint
ALTER TABLE "ai_client_accounts" ADD CONSTRAINT "ai_client_accounts_client_id_ai_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."ai_clients"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "ai_client_accounts_client_name" ON "ai_client_accounts" USING btree ("client_id",lower("name"));--> statement-breakpoint
ALTER TABLE "mcp_tokens" ADD CONSTRAINT "mcp_tokens_account_id_ai_client_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."ai_client_accounts"("id") ON DELETE no action ON UPDATE no action;