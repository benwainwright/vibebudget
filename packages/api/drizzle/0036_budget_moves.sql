CREATE TABLE "budget_moves" (
	"id" text PRIMARY KEY NOT NULL,
	"month" text NOT NULL,
	"how" text NOT NULL,
	"changes" jsonb NOT NULL,
	"created_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TRIGGER "budget_moves_bumps_data_version" AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "budget_moves" FOR EACH STATEMENT EXECUTE FUNCTION "bump_data_version"();
