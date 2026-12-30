CREATE TABLE "family_notes" (
	"family_id" uuid PRIMARY KEY NOT NULL,
	"text" varchar(500) NOT NULL,
	"version" integer NOT NULL,
	"editor_member_id" uuid NOT NULL,
	CONSTRAINT "family_note_version" CHECK ("family_notes"."version" > 0)
);
--> statement-breakpoint
ALTER TABLE "family_notes" ADD CONSTRAINT "family_notes_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "families"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "family_notes" ADD CONSTRAINT "family_note_editor" FOREIGN KEY ("family_id","editor_member_id") REFERENCES "family_members"("family_id","id") ON DELETE no action ON UPDATE no action;