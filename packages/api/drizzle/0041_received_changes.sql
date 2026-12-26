CREATE TABLE "received_changes" (
	"key" text PRIMARY KEY NOT NULL,
	"received_at" timestamp with time zone NOT NULL,
	"status" integer,
	"answer" text
);
