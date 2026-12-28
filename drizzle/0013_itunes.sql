ALTER TABLE "album" ALTER COLUMN "mbid" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "song" ALTER COLUMN "mbid" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "album" ADD COLUMN "itunes_id" text;--> statement-breakpoint
ALTER TABLE "artist" ADD COLUMN "itunes_id" text;--> statement-breakpoint
ALTER TABLE "artist" ADD COLUMN "itunes_synced_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "song" ADD COLUMN "itunes_id" text;--> statement-breakpoint
ALTER TABLE "album" ADD CONSTRAINT "album_itunesId_unique" UNIQUE("itunes_id");--> statement-breakpoint
ALTER TABLE "artist" ADD CONSTRAINT "artist_itunesId_unique" UNIQUE("itunes_id");--> statement-breakpoint
ALTER TABLE "song" ADD CONSTRAINT "song_itunesId_unique" UNIQUE("itunes_id");--> statement-breakpoint
ALTER TABLE "album" ADD CONSTRAINT "album_source" CHECK ("album"."mbid" is not null or "album"."itunes_id" is not null);--> statement-breakpoint
ALTER TABLE "song" ADD CONSTRAINT "song_source" CHECK ("song"."mbid" is not null or "song"."itunes_id" is not null);