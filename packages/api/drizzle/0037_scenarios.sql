CREATE TABLE "scenarios" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"overlay" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TRIGGER "scenarios_bumps_data_version" AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "scenarios" FOR EACH STATEMENT EXECUTE FUNCTION "bump_data_version"();
