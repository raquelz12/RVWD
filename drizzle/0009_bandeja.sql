ALTER TYPE "public"."notification_type" ADD VALUE 'sugerencia';--> statement-breakpoint
ALTER TABLE "notification" DROP CONSTRAINT "notification_once";--> statement-breakpoint
ALTER TABLE "notification" ADD COLUMN "inbox_id" text;--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_inbox_id_inbox_message_id_fk" FOREIGN KEY ("inbox_id") REFERENCES "public"."inbox_message"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "inbox_message_email_created_at_index" ON "inbox_message" USING btree ("email","created_at");--> statement-breakpoint
CREATE INDEX "inbox_message_user_id_created_at_index" ON "inbox_message" USING btree ("user_id","created_at");--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_once" UNIQUE NULLS NOT DISTINCT("user_id","actor_id","type","review_id","comment_id","album_id","log_id","inbox_id");--> statement-breakpoint
ALTER TABLE "inbox_message" ADD CONSTRAINT "inbox_message_length" CHECK (char_length("inbox_message"."message") between 1 and 2000);