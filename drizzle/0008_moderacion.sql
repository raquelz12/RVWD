ALTER TYPE "public"."notification_type" ADD VALUE 'moderacion';--> statement-breakpoint
ALTER TABLE "notification" DROP CONSTRAINT "notification_once";--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "suspended_until" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "comment" ADD COLUMN "deleted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "comment" ADD COLUMN "deleted_by_author" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "notification" ADD COLUMN "log_id" text;--> statement-breakpoint
ALTER TABLE "notification" ADD COLUMN "message" text;--> statement-breakpoint
ALTER TABLE "review" ADD COLUMN "deleted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "review" ADD COLUMN "deleted_by_author" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "report" ADD COLUMN "snapshot" text;--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_log_id_moderation_log_id_fk" FOREIGN KEY ("log_id") REFERENCES "public"."moderation_log"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "report_once_review" ON "report" USING btree ("reporter_id","review_id") WHERE "report"."status" = 'en_revision' and "report"."target_type" = 'rvw';--> statement-breakpoint
CREATE UNIQUE INDEX "report_once_comment" ON "report" USING btree ("reporter_id","comment_id") WHERE "report"."status" = 'en_revision' and "report"."target_type" = 'comentario';--> statement-breakpoint
CREATE UNIQUE INDEX "report_once_user" ON "report" USING btree ("reporter_id","reported_user_id") WHERE "report"."status" = 'en_revision' and "report"."target_type" = 'perfil';--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_once" UNIQUE NULLS NOT DISTINCT("user_id","actor_id","type","review_id","comment_id","album_id","log_id");--> statement-breakpoint
-- Hasta ahora solo podía eliminarlas quien las escribió. Los 90 días cuentan desde hoy
UPDATE "review" SET "deleted_at" = now(), "deleted_by_author" = true WHERE "status" = 'eliminada';--> statement-breakpoint
UPDATE "comment" SET "deleted_at" = now(), "deleted_by_author" = true WHERE "status" = 'eliminada';
