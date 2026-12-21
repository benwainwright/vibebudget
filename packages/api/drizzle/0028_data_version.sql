CREATE TABLE "data_version" (
	"id" integer PRIMARY KEY NOT NULL,
	"version" integer NOT NULL
);
--> statement-breakpoint
INSERT INTO "data_version" ("id", "version") VALUES (1, 0);
--> statement-breakpoint
CREATE FUNCTION "bump_data_version"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
	UPDATE "data_version" SET "version" = "version" + 1 WHERE "id" = 1;
	RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "accounts_bumps_data_version" AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "accounts" FOR EACH STATEMENT EXECUTE FUNCTION "bump_data_version"();
--> statement-breakpoint
CREATE TRIGGER "assignments_bumps_data_version" AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "assignments" FOR EACH STATEMENT EXECUTE FUNCTION "bump_data_version"();
--> statement-breakpoint
CREATE TRIGGER "auto_budget_runs_bumps_data_version" AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "auto_budget_runs" FOR EACH STATEMENT EXECUTE FUNCTION "bump_data_version"();
--> statement-breakpoint
CREATE TRIGGER "bank_links_bumps_data_version" AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "bank_links" FOR EACH STATEMENT EXECUTE FUNCTION "bump_data_version"();
--> statement-breakpoint
CREATE TRIGGER "categories_bumps_data_version" AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "categories" FOR EACH STATEMENT EXECUTE FUNCTION "bump_data_version"();
--> statement-breakpoint
CREATE TRIGGER "category_groups_bumps_data_version" AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "category_groups" FOR EACH STATEMENT EXECUTE FUNCTION "bump_data_version"();
--> statement-breakpoint
CREATE TRIGGER "category_targets_bumps_data_version" AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "category_targets" FOR EACH STATEMENT EXECUTE FUNCTION "bump_data_version"();
--> statement-breakpoint
CREATE TRIGGER "deleted_imports_bumps_data_version" AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "deleted_imports" FOR EACH STATEMENT EXECUTE FUNCTION "bump_data_version"();
--> statement-breakpoint
CREATE TRIGGER "payee_tags_bumps_data_version" AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "payee_tags" FOR EACH STATEMENT EXECUTE FUNCTION "bump_data_version"();
--> statement-breakpoint
CREATE TRIGGER "pending_transactions_bumps_data_version" AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "pending_transactions" FOR EACH STATEMENT EXECUTE FUNCTION "bump_data_version"();
--> statement-breakpoint
CREATE TRIGGER "pot_transfers_bumps_data_version" AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "pot_transfers" FOR EACH STATEMENT EXECUTE FUNCTION "bump_data_version"();
--> statement-breakpoint
CREATE TRIGGER "recurring_transactions_bumps_data_version" AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "recurring_transactions" FOR EACH STATEMENT EXECUTE FUNCTION "bump_data_version"();
--> statement-breakpoint
CREATE TRIGGER "rules_bumps_data_version" AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "rules" FOR EACH STATEMENT EXECUTE FUNCTION "bump_data_version"();
--> statement-breakpoint
CREATE TRIGGER "transaction_splits_bumps_data_version" AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "transaction_splits" FOR EACH STATEMENT EXECUTE FUNCTION "bump_data_version"();
--> statement-breakpoint
CREATE TRIGGER "transactions_bumps_data_version" AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "transactions" FOR EACH STATEMENT EXECUTE FUNCTION "bump_data_version"();
--> statement-breakpoint
CREATE TRIGGER "settings_bumps_data_version" AFTER INSERT OR UPDATE ON "settings" FOR EACH ROW WHEN (NEW."key" NOT LIKE 'scheduleSuggestionsCache:%' AND NEW."key" <> 'potSyncLock') EXECUTE FUNCTION "bump_data_version"();
--> statement-breakpoint
CREATE TRIGGER "settings_deleted_bumps_data_version" AFTER DELETE ON "settings" FOR EACH ROW WHEN (OLD."key" NOT LIKE 'scheduleSuggestionsCache:%' AND OLD."key" <> 'potSyncLock') EXECUTE FUNCTION "bump_data_version"();
--> statement-breakpoint
CREATE TRIGGER "settings_emptied_bumps_data_version" AFTER TRUNCATE ON "settings" FOR EACH STATEMENT EXECUTE FUNCTION "bump_data_version"();
