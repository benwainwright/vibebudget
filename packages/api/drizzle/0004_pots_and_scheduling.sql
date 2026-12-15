CREATE TABLE "pot_transfers" (
	"id" text PRIMARY KEY NOT NULL,
	"pot_id" text NOT NULL,
	"amount" integer NOT NULL,
	"dedupe_id" text NOT NULL,
	"status" text NOT NULL,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "settings" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "transaction_splits" (
	"id" text PRIMARY KEY NOT NULL,
	"transaction_id" text NOT NULL,
	"category_id" text NOT NULL,
	"amount" integer NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "categories" ADD COLUMN "target" integer;--> statement-breakpoint
ALTER TABLE "categories" ADD COLUMN "pot_id" text;--> statement-breakpoint
ALTER TABLE "category_groups" ADD COLUMN "pot_id" text;--> statement-breakpoint
ALTER TABLE "recurring_transactions" ADD COLUMN "amount" integer;--> statement-breakpoint
ALTER TABLE "recurring_transactions" ADD COLUMN "anchor_date" text;--> statement-breakpoint
ALTER TABLE "recurring_transactions" ADD COLUMN "is_salary" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "transaction_splits" ADD CONSTRAINT "transaction_splits_transaction_id_transactions_id_fk" FOREIGN KEY ("transaction_id") REFERENCES "public"."transactions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "transaction_splits_transaction_idx" ON "transaction_splits" USING btree ("transaction_id");