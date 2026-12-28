CREATE TABLE "album_artist" (
	"album_id" text NOT NULL,
	"artist_id" text NOT NULL,
	CONSTRAINT "album_artist_album_id_artist_id_pk" PRIMARY KEY("album_id","artist_id")
);
--> statement-breakpoint
CREATE TABLE "song_artist" (
	"song_id" text NOT NULL,
	"artist_id" text NOT NULL,
	CONSTRAINT "song_artist_song_id_artist_id_pk" PRIMARY KEY("song_id","artist_id")
);
--> statement-breakpoint
ALTER TABLE "artist" ALTER COLUMN "mbid" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "album" ADD COLUMN "credit" text;--> statement-breakpoint
ALTER TABLE "song" ADD COLUMN "credit" text;--> statement-breakpoint
ALTER TABLE "album_artist" ADD CONSTRAINT "album_artist_album_id_album_id_fk" FOREIGN KEY ("album_id") REFERENCES "public"."album"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "album_artist" ADD CONSTRAINT "album_artist_artist_id_artist_id_fk" FOREIGN KEY ("artist_id") REFERENCES "public"."artist"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "song_artist" ADD CONSTRAINT "song_artist_song_id_song_id_fk" FOREIGN KEY ("song_id") REFERENCES "public"."song"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "song_artist" ADD CONSTRAINT "song_artist_artist_id_artist_id_fk" FOREIGN KEY ("artist_id") REFERENCES "public"."artist"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "album_artist_artist_id_index" ON "album_artist" USING btree ("artist_id");--> statement-breakpoint
CREATE INDEX "song_artist_artist_id_index" ON "song_artist" USING btree ("artist_id");--> statement-breakpoint
ALTER TABLE "artist" ADD CONSTRAINT "artist_source" CHECK ("artist"."mbid" is not null or "artist"."itunes_id" is not null);--> statement-breakpoint
-- Los ya completados, para que lleguen sus colaboraciones
UPDATE "artist" SET "itunes_synced_at" = NULL;
