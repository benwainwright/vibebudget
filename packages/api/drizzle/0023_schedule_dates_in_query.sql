-- A schedule's first and last dates become part of its query. A query with
-- `or` in it goes in brackets first, so the dates apply to all of it.
UPDATE "recurring_transactions" SET "query" = concat_ws(' and ',
  CASE
    WHEN btrim("query") = '' THEN NULL
    WHEN "query" ~* '(^|[^a-z0-9_])or([^a-z0-9_]|$)' THEN '(' || btrim("query") || ')'
    ELSE btrim("query")
  END,
  CASE WHEN "match_from" IS NOT NULL THEN 'date >= ' || "match_from" END,
  -- The last payment could land a little late and still match, so the query allows for that.
  CASE WHEN "end_date" IS NOT NULL THEN 'date <= ' || to_char("end_date"::date + CASE "frequency"
    WHEN 'weekly' THEN 3 WHEN 'fortnightly' THEN 5 WHEN 'quarterly' THEN 14 WHEN 'yearly' THEN 14 ELSE 7 END, 'YYYY-MM-DD') END
) WHERE "match_from" IS NOT NULL OR "end_date" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "recurring_transactions" DROP COLUMN "match_from";--> statement-breakpoint
ALTER TABLE "recurring_transactions" DROP COLUMN "end_date";
