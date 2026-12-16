ALTER TABLE "category_targets" ADD COLUMN "kind" text DEFAULT 'monthly' NOT NULL;--> statement-breakpoint
ALTER TABLE "category_targets" ADD COLUMN "mode" text DEFAULT 'refill' NOT NULL;--> statement-breakpoint
ALTER TABLE "category_targets" ADD COLUMN "due_date" text;--> statement-breakpoint
ALTER TABLE "category_targets" ADD COLUMN "repeat" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "category_targets" ADD COLUMN "every" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "category_targets" ADD COLUMN "unit" text DEFAULT 'month' NOT NULL;