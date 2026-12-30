ALTER TABLE "family_tasks" ADD COLUMN "version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "family_tasks" ADD CONSTRAINT "task_version" CHECK ("family_tasks"."version" > 0);