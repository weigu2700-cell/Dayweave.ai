CREATE TABLE "family_invitations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"family_id" uuid NOT NULL,
	"created_by_member_id" uuid NOT NULL,
	"token_hash" varchar(64) NOT NULL,
	"created_at" timestamp with time zone DEFAULT statement_timestamp() NOT NULL,
	"expires_at" timestamp with time zone DEFAULT statement_timestamp() + interval '24 hours' NOT NULL,
	"revoked_at" timestamp with time zone,
	"accepted_at" timestamp with time zone,
	"accepted_by_member_id" uuid,
	CONSTRAINT "family_invitations_token_hash_unique" UNIQUE("token_hash"),
	CONSTRAINT "invitation_acceptance" CHECK (("family_invitations"."accepted_at" IS NULL) = ("family_invitations"."accepted_by_member_id" IS NULL)),
	CONSTRAINT "invitation_terminal_state" CHECK ("family_invitations"."revoked_at" IS NULL OR "family_invitations"."accepted_at" IS NULL)
);
--> statement-breakpoint
ALTER TABLE "family_invitations" ADD CONSTRAINT "family_invitations_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "families"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "family_invitations" ADD CONSTRAINT "family_invitations_created_by_member_id_family_members_id_fk" FOREIGN KEY ("created_by_member_id") REFERENCES "family_members"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "family_invitations" ADD CONSTRAINT "family_invitations_accepted_by_member_id_family_members_id_fk" FOREIGN KEY ("accepted_by_member_id") REFERENCES "family_members"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "pending_family_invitations" ON "family_invitations" USING btree ("family_id","expires_at") WHERE "family_invitations"."revoked_at" IS NULL AND "family_invitations"."accepted_at" IS NULL;