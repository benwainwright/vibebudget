CREATE TABLE "deleted_imports" (
	"account_id" text NOT NULL,
	"import_id" text NOT NULL,
	CONSTRAINT "deleted_imports_account_id_import_id_pk" PRIMARY KEY("account_id","import_id")
);
--> statement-breakpoint
ALTER TABLE "accounts" ADD COLUMN "bank_balance" integer;--> statement-breakpoint
ALTER TABLE "transaction_splits" ADD COLUMN "transfer_account_id" text;--> statement-breakpoint
ALTER TABLE "transaction_splits" ADD COLUMN "transfer_id" text;--> statement-breakpoint
ALTER TABLE "deleted_imports" ADD CONSTRAINT "deleted_imports_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transaction_splits" ADD CONSTRAINT "transaction_splits_transfer_account_id_accounts_id_fk" FOREIGN KEY ("transfer_account_id") REFERENCES "public"."accounts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transaction_splits" ADD CONSTRAINT "transaction_splits_transfer_id_transactions_id_fk" FOREIGN KEY ("transfer_id") REFERENCES "public"."transactions"("id") ON DELETE set null ON UPDATE no action;