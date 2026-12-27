CREATE TABLE "sessions" (
	"token_hash" varchar(64) PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT statement_timestamp() NOT NULL,
	"expires_at" timestamp with time zone DEFAULT statement_timestamp() + interval '168 hours' NOT NULL,
	"revoked_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE no action ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "sessions_user_id" ON "sessions" USING btree ("user_id");
--> statement-breakpoint
-- 停用和撤销在同一事务内完成，账号重新启用时旧凭据也不会恢复。
CREATE FUNCTION revoke_disabled_user_sessions() RETURNS trigger
LANGUAGE plpgsql SET search_path FROM CURRENT AS $$
BEGIN
  UPDATE sessions
  SET revoked_at = clock_timestamp()
  WHERE user_id = NEW.id AND revoked_at IS NULL;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER users_revoke_sessions
AFTER UPDATE OF status ON users
FOR EACH ROW WHEN (OLD.status = 'active' AND NEW.status = 'disabled')
EXECUTE FUNCTION revoke_disabled_user_sessions();
