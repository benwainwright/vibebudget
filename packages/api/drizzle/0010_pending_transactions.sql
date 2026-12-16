CREATE TABLE "pending_transactions" (
	"account_id" text NOT NULL,
	"import_id" text NOT NULL,
	"date" text NOT NULL,
	"amount" integer NOT NULL,
	"payee" text DEFAULT '' NOT NULL,
	"memo" text DEFAULT '' NOT NULL,
	CONSTRAINT "pending_transactions_account_id_import_id_pk" PRIMARY KEY("account_id","import_id")
);
--> statement-breakpoint
ALTER TABLE "pending_transactions" ADD CONSTRAINT "pending_transactions_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;