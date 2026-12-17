ALTER TABLE "transactions" ADD COLUMN "awaiting_bank" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "paired" boolean DEFAULT false NOT NULL;