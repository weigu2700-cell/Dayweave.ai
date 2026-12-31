ALTER TABLE "family_members" DROP CONSTRAINT "family_user_unique";--> statement-breakpoint
ALTER TABLE "family_members" ADD COLUMN "removed_at" timestamp with time zone;--> statement-breakpoint
CREATE UNIQUE INDEX "family_user_unique" ON "family_members" USING btree ("family_id","user_id") WHERE "family_members"."removed_at" IS NULL;--> statement-breakpoint
ALTER TABLE "family_members" ADD CONSTRAINT "owner_not_removed" CHECK ("family_members"."role" <> 'owner' OR "family_members"."removed_at" IS NULL);