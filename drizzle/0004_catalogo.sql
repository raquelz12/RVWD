CREATE TYPE "public"."album_type" AS ENUM('album', 'ep', 'single');--> statement-breakpoint
CREATE TABLE "album_song" (
	"album_id" text NOT NULL,
	"song_id" text NOT NULL,
	"position" integer NOT NULL,
	CONSTRAINT "album_song_album_id_song_id_pk" PRIMARY KEY("album_id","song_id")
);
--> statement-breakpoint
CREATE TABLE "api_slot" (
	"name" text PRIMARY KEY NOT NULL,
	"next_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "album" ADD COLUMN "type" "album_type" DEFAULT 'album' NOT NULL;--> statement-breakpoint
ALTER TABLE "album" ADD COLUMN "songs_synced_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "artist" ADD COLUMN "disambiguation" text;--> statement-breakpoint
ALTER TABLE "artist" ADD COLUMN "picture_credit" jsonb;--> statement-breakpoint
ALTER TABLE "artist" ADD COLUMN "albums_synced_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "album_song" ADD CONSTRAINT "album_song_album_id_album_id_fk" FOREIGN KEY ("album_id") REFERENCES "public"."album"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "album_song" ADD CONSTRAINT "album_song_song_id_song_id_fk" FOREIGN KEY ("song_id") REFERENCES "public"."song"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "album_song_song_id_index" ON "album_song" USING btree ("song_id");