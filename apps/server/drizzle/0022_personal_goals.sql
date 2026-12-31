CREATE TABLE "personal_goals" (
	"user_id" uuid NOT NULL,
	"goal_id" uuid NOT NULL,
	"title" varchar(100) NOT NULL,
	"deadline" date,
	"estimated_minutes" integer NOT NULL,
	"completed_minutes" integer DEFAULT 0 NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "personal_goals_user_id_goal_id_pk" PRIMARY KEY("user_id","goal_id"),
	CONSTRAINT "goal_title" CHECK (btrim("personal_goals"."title") <> ''),
	CONSTRAINT "goal_minutes" CHECK ("personal_goals"."estimated_minutes" > 0 AND "personal_goals"."completed_minutes" >= 0),
	CONSTRAINT "goal_version" CHECK ("personal_goals"."version" > 0)
);
--> statement-breakpoint
ALTER TABLE "personal_goals" ADD CONSTRAINT "personal_goals_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE no action ON UPDATE no action;