DROP INDEX "review_author_artist";--> statement-breakpoint
DROP INDEX "review_author_album";--> statement-breakpoint
DROP INDEX "review_author_song";--> statement-breakpoint
CREATE UNIQUE INDEX "review_author_artist" ON "review" USING btree ("author_id","artist_id") WHERE "review"."status" <> 'eliminada';--> statement-breakpoint
CREATE UNIQUE INDEX "review_author_album" ON "review" USING btree ("author_id","album_id") WHERE "review"."status" <> 'eliminada';--> statement-breakpoint
CREATE UNIQUE INDEX "review_author_song" ON "review" USING btree ("author_id","song_id") WHERE "review"."status" <> 'eliminada';