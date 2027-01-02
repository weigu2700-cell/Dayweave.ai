CREATE TABLE "family_notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"family_id" uuid NOT NULL,
	"task_id" uuid NOT NULL,
	"recipient_id" uuid NOT NULL,
	"actor_id" uuid NOT NULL,
	"request_version" integer NOT NULL,
	"kind" text NOT NULL,
	"status" text NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT statement_timestamp() NOT NULL,
	"read_at" timestamp with time zone,
	"closed_at" timestamp with time zone,
	CONSTRAINT "notification_instance" UNIQUE("family_id","task_id","request_version","recipient_id"),
	CONSTRAINT "notification_identity" CHECK ("family_notifications"."actor_id" <> "family_notifications"."recipient_id" AND "family_notifications"."request_version" > 0),
	CONSTRAINT "notification_state" CHECK (("family_notifications"."status" = 'pending') = ("family_notifications"."closed_at" IS NULL) AND (
      ("family_notifications"."kind" = 'request' AND "family_notifications"."status" IN ('pending','accepted','rejected','withdrawn','invalid')) OR
      ("family_notifications"."kind" IN ('accepted','rejected') AND "family_notifications"."status" = "family_notifications"."kind")))
);
--> statement-breakpoint
ALTER TABLE "family_notifications" ADD CONSTRAINT "notification_task" FOREIGN KEY ("family_id","task_id") REFERENCES "family_tasks"("family_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "family_notifications" ADD CONSTRAINT "notification_actor_id" FOREIGN KEY ("family_id","actor_id") REFERENCES "family_members"("family_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "family_notifications" ADD CONSTRAINT "notification_recipient_id" FOREIGN KEY ("family_id","recipient_id") REFERENCES "family_members"("family_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "notification_inbox" ON "family_notifications" USING btree ("family_id","recipient_id","created_at","id");