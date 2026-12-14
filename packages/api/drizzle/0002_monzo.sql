CREATE TABLE "bank_tokens" (
	"bank_link_id" text PRIMARY KEY NOT NULL,
	"encrypted" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "bank_tokens" ADD CONSTRAINT "bank_tokens_bank_link_id_bank_links_id_fk" FOREIGN KEY ("bank_link_id") REFERENCES "public"."bank_links"("id") ON DELETE cascade ON UPDATE no action;