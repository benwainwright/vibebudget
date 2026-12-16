ALTER TABLE "transactions" ADD COLUMN "pot_id" text;--> statement-breakpoint
CREATE INDEX "transactions_pot_idx" ON "transactions" USING btree ("pot_id");