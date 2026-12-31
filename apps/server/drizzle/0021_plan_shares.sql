CREATE TABLE "plan_shares" (
	"user_id" uuid NOT NULL,
	"plan_id" uuid NOT NULL,
	"family_id" uuid NOT NULL,
	"sender_id" uuid NOT NULL,
	"recipient_id" uuid NOT NULL,
	"scope" jsonb NOT NULL,
	CONSTRAINT "plan_shares_user_id_plan_id_sender_id_recipient_id_pk" PRIMARY KEY("user_id","plan_id","sender_id","recipient_id"),
	CONSTRAINT "share_distinct_members" CHECK ("plan_shares"."sender_id" <> "plan_shares"."recipient_id"),
	CONSTRAINT "share_scope" CHECK ("plan_shares"."scope" = '{"mode":"busy"}'::jsonb OR (
    "plan_shares"."scope" @> '{"mode":"details"}'::jsonb
    AND "plan_shares"."scope" - ARRAY['title','schedule','completed'] = '{"mode":"details"}'::jsonb
    AND jsonb_typeof("plan_shares"."scope"->'title') IS NOT DISTINCT FROM 'boolean'
    AND jsonb_typeof("plan_shares"."scope"->'schedule') IS NOT DISTINCT FROM 'boolean'
    AND jsonb_typeof("plan_shares"."scope"->'completed') IS NOT DISTINCT FROM 'boolean'
    AND NOT "plan_shares"."scope" @> '{"title":false,"schedule":false,"completed":false}'::jsonb
  ))
);
--> statement-breakpoint
ALTER TABLE "plan_shares" ADD CONSTRAINT "share_plan" FOREIGN KEY ("user_id","plan_id") REFERENCES "personal_plans"("user_id","plan_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_shares" ADD CONSTRAINT "share_sender" FOREIGN KEY ("family_id","sender_id") REFERENCES "family_members"("family_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "plan_shares" ADD CONSTRAINT "share_recipient" FOREIGN KEY ("family_id","recipient_id") REFERENCES "family_members"("family_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "share_inbox" ON "plan_shares" USING btree ("recipient_id");