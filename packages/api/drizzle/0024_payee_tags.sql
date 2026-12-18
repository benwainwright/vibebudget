CREATE TABLE "payee_tags" (
	"payee" text PRIMARY KEY NOT NULL,
	"tags" text[] DEFAULT '{}'::text[] NOT NULL
);
