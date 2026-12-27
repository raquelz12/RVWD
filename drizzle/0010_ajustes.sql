ALTER TYPE "public"."notification_type" ADD VALUE 'legal';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'admin';--> statement-breakpoint
CREATE TABLE "news_item" (
	"id" text PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"from_suggestion" boolean DEFAULT false NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "news_item_length" CHECK (char_length("news_item"."title") between 1 and 80 and char_length("news_item"."body") between 1 and 300)
);
--> statement-breakpoint
ALTER TABLE "notification" DROP CONSTRAINT "notification_once";--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "admin_prefs" jsonb;--> statement-breakpoint
ALTER TABLE "notification" ADD COLUMN "event_key" text;--> statement-breakpoint
ALTER TABLE "notification" ADD COLUMN "link" text;--> statement-breakpoint
ALTER TABLE "report" ADD COLUMN "automatic" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "legal_section" ADD COLUMN "group" text DEFAULT 'general' NOT NULL;--> statement-breakpoint
ALTER TABLE "news_item" ADD CONSTRAINT "news_item_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "news_item_created_at_index" ON "news_item" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "report_auto_review" ON "report" USING btree ("review_id") WHERE "report"."automatic" and "report"."status" = 'en_revision' and "report"."target_type" = 'rvw';--> statement-breakpoint
CREATE UNIQUE INDEX "report_auto_comment" ON "report" USING btree ("comment_id") WHERE "report"."automatic" and "report"."status" = 'en_revision' and "report"."target_type" = 'comentario';--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_once" UNIQUE NULLS NOT DISTINCT("user_id","actor_id","type","review_id","comment_id","album_id","log_id","inbox_id","event_key");