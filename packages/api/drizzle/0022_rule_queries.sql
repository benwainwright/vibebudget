ALTER TABLE "recurring_transactions" ALTER COLUMN "conditions" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "rules" ALTER COLUMN "conditions" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "recurring_transactions" ADD COLUMN "query" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "rules" ADD COLUMN "query" text DEFAULT '' NOT NULL;