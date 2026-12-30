CREATE TABLE "email_codes" (
	"email" varchar(254) PRIMARY KEY NOT NULL,
	"digest" varchar(64) NOT NULL,
	"sent_at" timestamp with time zone DEFAULT statement_timestamp() NOT NULL,
	"failures" integer DEFAULT 0 NOT NULL,
	"used_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "email" varchar(254);
--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_email_unique" UNIQUE("email");
