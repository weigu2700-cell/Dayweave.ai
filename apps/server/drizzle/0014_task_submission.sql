ALTER TABLE "family_tasks" ADD COLUMN "submission_key" text;--> statement-breakpoint
ALTER TABLE "family_tasks" ADD COLUMN "draft_digest" text;--> statement-breakpoint
ALTER TABLE "family_tasks" ADD CONSTRAINT "family_tasks_submission_key_unique" UNIQUE("submission_key");