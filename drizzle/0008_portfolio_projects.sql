CREATE TABLE "portfolio_projects" (
	"id" text PRIMARY KEY NOT NULL,
	"business_id" text,
	"entity_id" text,
	"name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"status" text DEFAULT 'Planned' NOT NULL,
	"next_action" text DEFAULT '' NOT NULL,
	"url" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "portfolio_projects_one_parent" CHECK (num_nonnulls("portfolio_projects"."business_id", "portfolio_projects"."entity_id") = 1),
	CONSTRAINT "portfolio_projects_valid_status" CHECK ("portfolio_projects"."status" in ('Planned', 'Active', 'Blocked', 'Done', 'Archived'))
);
--> statement-breakpoint
ALTER TABLE "portfolio_projects" ADD CONSTRAINT "portfolio_projects_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "portfolio_projects" ADD CONSTRAINT "portfolio_projects_entity_id_entities_id_fk" FOREIGN KEY ("entity_id") REFERENCES "public"."entities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "portfolio_projects_business_name" ON "portfolio_projects" USING btree ("business_id",lower("name"));--> statement-breakpoint
CREATE UNIQUE INDEX "portfolio_projects_entity_name" ON "portfolio_projects" USING btree ("entity_id",lower("name"));