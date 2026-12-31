CREATE OR REPLACE FUNCTION "bump_data_version"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  source text := TG_TABLE_NAME;
BEGIN
  IF TG_TABLE_NAME = 'settings' AND TG_OP <> 'TRUNCATE' THEN
    source := CASE WHEN TG_OP = 'DELETE' THEN OLD.key ELSE NEW.key END;
    IF source NOT IN ('payees-not-same', 'dismissedScheduleSuggestions', 'dashboard', 'notifications', 'monthReviewed') THEN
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
