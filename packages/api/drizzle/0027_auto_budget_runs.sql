CREATE TABLE "auto_budget_runs" (
	"id" text PRIMARY KEY NOT NULL,
	"trigger" jsonb NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"finished_at" timestamp with time zone,
	"outcome" jsonb,
	"error" text
);
