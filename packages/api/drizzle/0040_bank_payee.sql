ALTER TABLE "pending_transactions" ADD COLUMN "bank_payee" text;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "bank_payee" text;