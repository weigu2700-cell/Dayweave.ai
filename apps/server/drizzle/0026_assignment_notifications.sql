ALTER TABLE "family_notifications" DROP CONSTRAINT "notification_state";--> statement-breakpoint
ALTER TABLE "family_notifications" ADD CONSTRAINT "notification_state" CHECK (("family_notifications"."status" = 'pending') = ("family_notifications"."closed_at" IS NULL) AND (
      ("family_notifications"."kind" = 'request' AND "family_notifications"."status" IN ('pending','accepted','rejected','withdrawn','invalid')) OR
      ("family_notifications"."kind" IN ('accepted','rejected','assigned','unassigned','rescheduled') AND "family_notifications"."status" = "family_notifications"."kind")));