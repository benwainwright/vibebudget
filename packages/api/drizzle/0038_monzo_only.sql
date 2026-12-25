-- The app only links to Monzo now. An account linked through anything else stays, with its transactions, as one that isn't linked.
DELETE FROM "bank_links" WHERE "provider" <> 'monzo';--> statement-breakpoint
ALTER TABLE "bank_links" RENAME COLUMN "requisition_id" TO "external_id";--> statement-breakpoint
ALTER TABLE "bank_links" DROP COLUMN "provider";--> statement-breakpoint
ALTER TABLE "bank_links" DROP COLUMN "institution_id";--> statement-breakpoint
ALTER TABLE "bank_links" DROP COLUMN "institution_name";
