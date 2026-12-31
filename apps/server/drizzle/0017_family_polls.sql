CREATE TABLE "family_polls" (
	"family_id" uuid NOT NULL,
	"poll_id" uuid NOT NULL,
	"creator_id" uuid NOT NULL,
	"title" varchar(60) NOT NULL,
	"dates" jsonb NOT NULL,
	"votes" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"closed" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "family_polls_family_id_poll_id_pk" PRIMARY KEY("family_id","poll_id"),
	CONSTRAINT "poll_title_not_blank" CHECK ("family_polls"."title" ~ '[^[:space:]]'),
	CONSTRAINT "poll_dates" CHECK (jsonb_typeof("family_polls"."dates") = 'array' AND jsonb_array_length("family_polls"."dates") BETWEEN 2 AND 6),
	CONSTRAINT "poll_votes" CHECK (jsonb_typeof("family_polls"."votes") = 'object')
);
--> statement-breakpoint
ALTER TABLE "family_polls" ADD CONSTRAINT "family_poll_creator" FOREIGN KEY ("family_id","creator_id") REFERENCES "family_members"("family_id","id") ON DELETE no action ON UPDATE no action;
