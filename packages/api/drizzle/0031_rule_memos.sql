ALTER TABLE "rules" ADD COLUMN "memo" text;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "memo_by_hand" boolean DEFAULT false NOT NULL;--> statement-breakpoint
UPDATE "transactions" SET "memo_by_hand" = true WHERE "source" = 'manual' AND "memo" <> '';