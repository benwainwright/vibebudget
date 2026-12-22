CREATE TABLE "payment_changes" (
	"recurring_id" text NOT NULL,
	"due" text NOT NULL,
	"date" text NOT NULL,
	"amount" integer,
	"splits" jsonb DEFAULT '[]'::jsonb NOT NULL,
	CONSTRAINT "payment_changes_recurring_id_due_pk" PRIMARY KEY("recurring_id","due")
);
--> statement-breakpoint
ALTER TABLE "payment_changes" ADD CONSTRAINT "payment_changes_recurring_id_recurring_transactions_id_fk" FOREIGN KEY ("recurring_id") REFERENCES "public"."recurring_transactions"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE TRIGGER "payment_changes_bumps_data_version" AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "payment_changes" FOR EACH STATEMENT EXECUTE FUNCTION "bump_data_version"();
