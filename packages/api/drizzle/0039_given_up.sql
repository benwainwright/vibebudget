CREATE TABLE "given_up" (
	"category_id" text NOT NULL,
	"month" text NOT NULL,
	"amount" integer NOT NULL,
	CONSTRAINT "given_up_category_id_month_pk" PRIMARY KEY("category_id","month")
);
--> statement-breakpoint
ALTER TABLE "given_up" ADD CONSTRAINT "given_up_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE TRIGGER "given_up_bumps_data_version" AFTER INSERT OR UPDATE OR DELETE OR TRUNCATE ON "given_up" FOR EACH STATEMENT EXECUTE FUNCTION "bump_data_version"();
