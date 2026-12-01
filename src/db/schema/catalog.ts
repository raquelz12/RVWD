// Catálogo musical: copia propia de lo que se busca o reseña en MusicBrainz.
// Las RVWs, favs y tops apuntan a estas filas, nunca a la API externa.
// Contadores y notas medias no se guardan: se calculan con consultas.
import { date, index, integer, pgTable, text } from 'drizzle-orm/pg-core';
import { createdAt, id, updatedAt } from './common';

export const artist = pgTable('artist', {
    id: id(),
    /** Id de MusicBrainz */
    mbid: text().notNull().unique(),
    name: text().notNull(),
    pictureUrl: text(),
    createdAt: createdAt(),
    /** Última vez que se refrescó desde MusicBrainz */
    updatedAt: updatedAt(),
}, (t) => [index().on(t.name)]);

export const album = pgTable('album', {
    id: id(),
    /** Id del release group de MusicBrainz */
    mbid: text().notNull().unique(),
    artistId: text().notNull().references(() => artist.id, { onDelete: 'cascade' }),
    name: text().notNull(),
    coverUrl: text(),
    releaseDate: date(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
}, (t) => [index().on(t.artistId), index().on(t.name)]);

export const song = pgTable('song', {
    id: id(),
    /** Id de la grabación (recording) de MusicBrainz */
    mbid: text().notNull().unique(),
    /** Solo el artista principal (los feat. no se guardan de momento) */
    artistId: text().notNull().references(() => artist.id, { onDelete: 'cascade' }),
    albumId: text().references(() => album.id, { onDelete: 'set null' }),
    name: text().notNull(),
    durationMs: integer(),
    releaseDate: date(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
}, (t) => [index().on(t.artistId), index().on(t.albumId), index().on(t.name)]);
