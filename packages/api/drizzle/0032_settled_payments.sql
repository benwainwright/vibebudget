CREATE TABLE "settled_payments" (
	"recurring_id" text NOT NULL,
	"date" text NOT NULL,
	"transaction_id" text,
	CONSTRAINT "settled_payments_recurring_id_date_pk" PRIMARY KEY("recurring_id","date"),
	CONSTRAINT "settled_payments_transaction_id_unique" UNIQUE("transaction_id")
);
--> statement-breakpoint
ALTER TABLE "settled_payments" ADD CONSTRAINT "settled_payments_recurring_id_recurring_transactions_id_fk" FOREIGN KEY ("recurring_id") REFERENCES "public"."recurring_transactions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "settled_payments" ADD CONSTRAINT "settled_payments_transaction_id_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."transactions"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE TRIGGER "settled_payments_bumps_data_version" AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "settled_payments" FOR EACH STATEMENT EXECUTE FUNCTION "bump_data_version"();
