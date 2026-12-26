ALTER TYPE "public"."notification_type" ADD VALUE 'respuesta' BEFORE 'fav_review';--> statement-breakpoint
ALTER TYPE "public"."notification_type" ADD VALUE 'nuevo_disco';--> statement-breakpoint
ALTER TABLE "notification" ALTER COLUMN "actor_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "notification" ADD COLUMN "album_id" text;--> statement-breakpoint
ALTER TABLE "notification" ADD COLUMN "read_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_album_id_album_id_fk" FOREIGN KEY ("album_id") REFERENCES "public"."album"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_once" UNIQUE NULLS NOT DISTINCT("user_id","actor_id","type","review_id","comment_id","album_id");