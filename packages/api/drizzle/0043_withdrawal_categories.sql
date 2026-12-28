CREATE TABLE "withdrawal_categories" (
	"account_id" text NOT NULL,
	"from_month" text NOT NULL,
	"until_month" text,
	"category_id" text NOT NULL,
	CONSTRAINT "withdrawal_categories_account_id_from_month_pk" PRIMARY KEY("account_id","from_month")
);
--> statement-breakpoint
ALTER TABLE "withdrawal_categories" ADD CONSTRAINT "withdrawal_categories_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "withdrawal_categories" ADD CONSTRAINT "withdrawal_categories_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE cascade ON UPDATE no action;