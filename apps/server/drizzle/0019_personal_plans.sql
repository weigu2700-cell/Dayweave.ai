CREATE TABLE "personal_plans" (
	"user_id" uuid NOT NULL,
	"plan_id" uuid NOT NULL,
	"title" varchar(100) NOT NULL,
	"date" date,
	"time" varchar(5),
	"completed" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "personal_plans_user_id_plan_id_pk" PRIMARY KEY("user_id","plan_id"),
	CONSTRAINT "personal_title" CHECK (btrim("personal_plans"."title") <> ''),
	CONSTRAINT "personal_time" CHECK ("personal_plans"."time" IS NULL OR
    ("personal_plans"."date" IS NOT NULL AND "personal_plans"."time" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'))
);
--> statement-breakpoint
ALTER TABLE "personal_plans" ADD CONSTRAINT "personal_plans_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE no action ON UPDATE no action;