ALTER TABLE "family_tasks" ADD COLUMN "assignee_id" uuid;--> statement-breakpoint
ALTER TABLE "family_members" ADD CONSTRAINT "family_member_identity" UNIQUE("family_id","id");--> statement-breakpoint
ALTER TABLE "family_tasks" ADD CONSTRAINT "family_task_assignee" FOREIGN KEY ("family_id","assignee_id") REFERENCES "family_members"("family_id","id") ON DELETE no action ON UPDATE no action;
