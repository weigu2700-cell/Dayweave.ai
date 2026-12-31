ALTER TABLE "family_polls" ADD COLUMN "scheduled_task_id" uuid;--> statement-breakpoint
ALTER TABLE "family_tasks" ADD CONSTRAINT "family_task_identity" UNIQUE("family_id","id");--> statement-breakpoint
ALTER TABLE "family_polls" ADD CONSTRAINT "family_poll_task" FOREIGN KEY ("family_id","scheduled_task_id") REFERENCES "family_tasks"("family_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "family_polls" ADD CONSTRAINT "poll_task_closed" CHECK ("family_polls"."scheduled_task_id" IS NULL OR "family_polls"."closed");
