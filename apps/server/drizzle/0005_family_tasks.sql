CREATE TABLE "family_tasks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"family_id" uuid NOT NULL,
	"title" varchar(100) NOT NULL,
	"scheduled_on" date,
	"category" text NOT NULL,
	"completed" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "task_title_not_blank" CHECK ("family_tasks"."title" ~ '[^[:space:]]'),
	CONSTRAINT "task_category" CHECK ("family_tasks"."category" IN ('家务','采购','孩子','出游','其他'))
);
--> statement-breakpoint
ALTER TABLE "family_tasks" ADD CONSTRAINT "family_tasks_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "families"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "family_task_order" ON "family_tasks" USING btree ("family_id","created_at","id");