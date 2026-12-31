ALTER TABLE "personal_plans" ADD COLUMN "original" jsonb;--> statement-breakpoint
-- 0019 只支持切换完成状态，现有标题和时间就是原始创建内容。
UPDATE "personal_plans"
SET "original" = jsonb_build_object('planId', "plan_id", 'title', "title", 'date', "date", 'time', "time");--> statement-breakpoint
ALTER TABLE "personal_plans" ALTER COLUMN "original" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "personal_plans" ADD COLUMN "version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "personal_plans" ADD COLUMN "trashed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "personal_plans" ADD CONSTRAINT "personal_version" CHECK ("personal_plans"."version" > 0);
