ALTER TABLE "data_version" ADD COLUMN "revisions" jsonb DEFAULT '{}'::jsonb NOT NULL;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION "bump_data_version"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  source text := TG_TABLE_NAME;
BEGIN
  IF TG_TABLE_NAME = 'settings' AND TG_OP <> 'TRUNCATE' THEN
    source := CASE WHEN TG_OP = 'DELETE' THEN OLD.key ELSE NEW.key END;
    IF source NOT IN ('payees-not-same', 'dismissedScheduleSuggestions', 'dashboard', 'notifications') THEN
      source := 'other_settings';
    END IF;
  END IF;
  UPDATE "data_version"
    SET "version" = "version" + 1,
        "revisions" = "revisions" || jsonb_build_object(source, "version" + 1)
    WHERE "id" = 1;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "withdrawal_categories_bumps_data_version" AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "withdrawal_categories" FOR EACH STATEMENT EXECUTE FUNCTION "bump_data_version"();
--> statement-breakpoint
CREATE TRIGGER "access_tokens_bumps_data_version" AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "access_tokens" FOR EACH STATEMENT EXECUTE FUNCTION "bump_data_version"();
