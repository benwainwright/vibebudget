CREATE TABLE "target_snoozes" (
	"category_id" text NOT NULL,
	"month" text NOT NULL,
	CONSTRAINT "target_snoozes_category_id_month_pk" PRIMARY KEY("category_id","month")
);
--> statement-breakpoint
ALTER TABLE "target_snoozes" ADD CONSTRAINT "target_snoozes_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE TRIGGER "target_snoozes_bumps_data_version" AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "target_snoozes" FOR EACH STATEMENT EXECUTE FUNCTION "bump_data_version"();
