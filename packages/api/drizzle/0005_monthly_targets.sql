CREATE TABLE "category_targets" (
	"category_id" text NOT NULL,
	"month" text NOT NULL,
	"amount" integer,
	CONSTRAINT "category_targets_category_id_month_pk" PRIMARY KEY("category_id","month")
);
--> statement-breakpoint
ALTER TABLE "category_targets" ADD CONSTRAINT "category_targets_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
-- Targets set before they became monthly apply to every month.
INSERT INTO "category_targets" ("category_id", "month", "amount") SELECT "id", '2000-01', "target" FROM "categories" WHERE "target" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "categories" DROP COLUMN "target";