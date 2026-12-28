// Catálogo musical: copia propia de lo que se busca o reseña en MusicBrainz, completada con iTunes.
// Las RVWs, favs y tops apuntan a estas filas, nunca a la API externa.
// Contadores y notas medias no se guardan: se calculan con consultas.
import { sql } from 'drizzle-orm';
import { check, date, index, integer, jsonb, pgEnum, pgTable, primaryKey, text, timestamp } from 'drizzle-orm/pg-core';
import { createdAt, id, updatedAt } from './common';

/** Autor y licencia de una foto de Wikimedia: hay que enseñarlos donde se vea en grande */
export interface PictureCredit {
    author: string;
    license: string;
    licenseUrl: string | null;
    /** Página de la foto en Wikimedia Commons */
    sourceUrl: string;
}

export const albumType = pgEnum('album_type', ['album', 'ep', 'single']);

export const artist = pgTable('artist', {
    id: id(),
    /** Id de MusicBrainz; null = solo está en iTunes */
    mbid: text().unique(),
    name: text().notNull(),
    /** Para distinguir a los que se llaman igual ("Spanish singer"). Lo escribe MusicBrainz, en inglés */
    disambiguation: text(),
    /** Foto de Wikimedia, si tiene */
    pictureUrl: text(),
    pictureCredit: jsonb().$type<PictureCredit>(),
    /** Cuándo se trajeron sus discos; null = todavía no */
    albumsSyncedAt: timestamp({ withTimezone: true }),
    /** Id de iTunes; null = no se sabe cuál es */
    itunesId: text().unique(),
    /** Cuándo se completó con iTunes (aunque no estuviera); null = todavía no */
    itunesSyncedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    /** Última vez que se refrescó desde MusicBrainz */
    updatedAt: updatedAt(),
}, (t) => [index().on(t.name), check('artist_source', sql`${t.mbid} is not null or ${t.itunesId} is not null`)]);

export const album = pgTable('album', {
    id: id(),
    /** Id del release group de MusicBrainz; null = solo está en iTunes */
    mbid: text().unique(),
    itunesId: text().unique(),
    /** El principal. Los demás, en albumArtist */
    artistId: text().notNull().references(() => artist.id, { onDelete: 'cascade' }),
    /** Los nombres de todos ("CA7RIEL & Paco Amoroso"); null = solo el principal */
    credit: text(),
    name: text().notNull(),
    type: albumType().notNull().default('album'),
    coverUrl: text(),
    /** Si solo se sabe el año o el mes, el día 1 */
    releaseDate: date(),
    /** Cuándo se trajeron sus canciones; null = todavía no */
    songsSyncedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
}, (t) => [
    index().on(t.artistId),
    index().on(t.name),
    check('album_source', sql`${t.mbid} is not null or ${t.itunesId} is not null`),
]);

export const song = pgTable('song', {
    id: id(),
    /** Id de la grabación (recording) de MusicBrainz; null = solo está en iTunes */
    mbid: text().unique(),
    itunesId: text().unique(),
    /** El principal. Los demás, en songArtist */
    artistId: text().notNull().references(() => artist.id, { onDelete: 'cascade' }),
    /** Los nombres de todos ("Jon Z & FANTA ROSARIO"); null = solo el principal */
    credit: text(),
    /** El disco con el que se enseña. Puede estar en más: ver albumSong */
    albumId: text().references(() => album.id, { onDelete: 'set null' }),
    name: text().notNull(),
    durationMs: integer(),
    releaseDate: date(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
}, (t) => [
    index().on(t.artistId),
    index().on(t.albumId),
    index().on(t.name),
    check('song_source', sql`${t.mbid} is not null or ${t.itunesId} is not null`),
]);

/** Las canciones de cada disco, en orden. La misma puede estar en varios (en un EP y luego en el álbum) */
export const albumSong = pgTable('album_song', {
    albumId: text().notNull().references(() => album.id, { onDelete: 'cascade' }),
    songId: text().notNull().references(() => song.id, { onDelete: 'cascade' }),
    position: integer().notNull(),
}, (t) => [primaryKey({ columns: [t.albumId, t.songId] }), index().on(t.songId)]);

// Los otros artistas de un disco o de una canción, sin el principal. Solo los que se sabe seguro quiénes son:
// los demás están únicamente en el texto de credit

export const albumArtist = pgTable('album_artist', {
    albumId: text().notNull().references(() => album.id, { onDelete: 'cascade' }),
    artistId: text().notNull().references(() => artist.id, { onDelete: 'cascade' }),
}, (t) => [primaryKey({ columns: [t.albumId, t.artistId] }), index().on(t.artistId)]);

export const songArtist = pgTable('song_artist', {
    songId: text().notNull().references(() => song.id, { onDelete: 'cascade' }),
    artistId: text().notNull().references(() => artist.id, { onDelete: 'cascade' }),
}, (t) => [primaryKey({ columns: [t.songId, t.artistId] }), index().on(t.artistId)]);

/** Turno para llamar a una API externa con límite: así lo comparten todas las copias de la web */
export const apiSlot = pgTable('api_slot', {
    name: text().primaryKey(),
    /** Antes de este momento no se puede hacer la siguiente petición */
    nextAt: timestamp({ withTimezone: true }).notNull(),
});
