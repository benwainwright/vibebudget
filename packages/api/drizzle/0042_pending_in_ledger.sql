ALTER TABLE "transactions" ADD COLUMN "pending" boolean DEFAULT false NOT NULL;--> statement-breakpoint
UPDATE "transactions" SET
  "source" = 'bank',
  "import_id" = waiting."import_id",
  "date" = waiting."date",
  "amount" = waiting."amount",
  "bank_payee" = coalesce(waiting."bank_payee", waiting."payee"),
  "memo" = coalesce(nullif("transactions"."memo", ''), waiting."memo"),
  "recurring_id" = coalesce("transactions"."recurring_id", waiting."recurring_id"),
  "awaiting_bank" = false,
  "pending" = true,
  "paired" = true
FROM "pending_transactions" waiting
WHERE "transactions"."awaiting_bank"
  AND "transactions"."account_id" = waiting."account_id"
  AND "transactions"."pending_import_id" = waiting."import_id"
  AND ("transactions"."category_id" IS DISTINCT FROM 'split' OR "transactions"."amount" = waiting."amount")
  AND NOT EXISTS (
    SELECT 1 FROM "transactions" known
    WHERE known."account_id" = waiting."account_id" AND known."import_id" = waiting."import_id"
  );--> statement-breakpoint
INSERT INTO "transactions" (
  "id", "account_id", "date", "amount", "payee", "bank_payee", "memo",
  "category_id", "category_by_hand", "source", "import_id", "recurring_id", "pending"
)
SELECT
  gen_random_uuid()::text, "account_id", "date", "amount", "payee", coalesce("bank_payee", "payee"), "memo",
  nullif("category_id", 'transfer'), "chosen" AND nullif("category_id", 'transfer') IS NOT NULL, 'bank', "import_id", "recurring_id", true
FROM "pending_transactions" waiting
WHERE NOT EXISTS (
  SELECT 1 FROM "deleted_imports" deleted
  WHERE deleted."account_id" = waiting."account_id" AND deleted."import_id" = waiting."import_id"
)
ON CONFLICT DO NOTHING;--> statement-breakpoint
DROP TABLE "pending_transactions" CASCADE;--> statement-breakpoint
ALTER TABLE "transactions" DROP COLUMN "pending_import_id";
