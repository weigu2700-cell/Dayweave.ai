ALTER TABLE "family_tasks" ADD COLUMN "deleted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "family_tasks" ADD COLUMN "trash_members" uuid[];--> statement-breakpoint
ALTER TABLE "family_tasks" ADD CONSTRAINT "task_trash_state" CHECK (("family_tasks"."deleted_at" IS NULL) = ("family_tasks"."trash_members" IS NULL));