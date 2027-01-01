ALTER TABLE "users" ADD COLUMN "avatar_color" text DEFAULT 'indigo' NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "theme" text DEFAULT 'system' NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "accent" text DEFAULT 'indigo' NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "language" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "calendar_view" text DEFAULT 'week' NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "reduce_motion" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "profile_version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "valid_profile_colors" CHECK ("users"."avatar_color" IN ('indigo','teal','rose','amber') AND "users"."accent" IN ('indigo','teal','rose','amber'));--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "valid_profile_theme" CHECK ("users"."theme" IN ('system','light','dark'));--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "valid_profile_language" CHECK ("users"."language" IN ('auto','zh','en'));--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "valid_calendar_view" CHECK ("users"."calendar_view" IN ('week','members'));--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "positive_profile_version" CHECK ("users"."profile_version" > 0);