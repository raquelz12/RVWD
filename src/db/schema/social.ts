// RVWs, comentarios, favs, seguidores, bloqueos, top 4 y notificaciones.
// Al eliminar una cuenta, sus RVWs y comentarios se quedan con autor vacío ("usuario eliminado"),
// salvo que marque la casilla de borrarlos también (eso lo hace la acción de eliminar, antes de borrar el usuario).
import { sql } from 'drizzle-orm';
import {
    boolean, check, index, numeric, pgEnum, pgTable, primaryKey, smallint, text, timestamp, unique, uniqueIndex,
    type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { user } from './auth';
import { album, artist, song } from './catalog';
import { createdAt, id } from './common';
import { inboxMessage, moderationLog } from './moderation';

export const contentStatus = pgEnum('content_status', ['publicada', 'oculta', 'eliminada']);

export const review = pgTable('review', {
    id: id(),
    /** null = usuario eliminado */
    authorId: text().references(() => user.id, { onDelete: 'set null' }),
    // Lo reseñado: una sola de las tres
    artistId: text().references(() => artist.id, { onDelete: 'cascade' }),
    albumId: text().references(() => album.id, { onDelete: 'cascade' }),
    songId: text().references(() => song.id, { onDelete: 'cascade' }),
    /** De 0 a 10 con un decimal */
    score: numeric({ precision: 3, scale: 1, mode: 'number' }).notNull(),
    title: text().notNull(),
    text: text().notNull(),
    status: contentStatus().notNull().default('publicada'),
    /** Cuándo se eliminó: a los 90 días se borra del todo (src/lib/contentRetention.ts) */
    deletedAt: timestamp({ withTimezone: true }),
    /** La eliminó quien la escribió, no un admin: no se puede restaurar */
    deletedByAuthor: boolean().notNull().default(false),
    /** La escribió una cuenta privada ya eliminada: no la ve nadie, pero cuenta en la media */
    authorWasPrivate: boolean().notNull().default(false),
    createdAt: createdAt(),
    editedAt: timestamp({ withTimezone: true }),
}, (t) => [
    // Exactamente una de las tres tiene valor
    check('review_one_target', sql`num_nonnulls(${t.artistId}, ${t.albumId}, ${t.songId}) = 1`),
    check('review_score_range', sql`${t.score} >= 0 and ${t.score} <= 10`),
    // Una RVW por usuario y elemento. Las eliminadas se guardan para moderación y no impiden escribir otra
    uniqueIndex('review_author_artist').on(t.authorId, t.artistId).where(sql`${t.status} <> 'eliminada'`),
    uniqueIndex('review_author_album').on(t.authorId, t.albumId).where(sql`${t.status} <> 'eliminada'`),
    uniqueIndex('review_author_song').on(t.authorId, t.songId).where(sql`${t.status} <> 'eliminada'`),
    index().on(t.artistId),
    index().on(t.albumId),
    index().on(t.songId),
    index().on(t.createdAt),
]);

export const comment = pgTable('comment', {
    id: id(),
    reviewId: text().notNull().references(() => review.id, { onDelete: 'cascade' }),
    /** null = usuario eliminado */
    authorId: text().references(() => user.id, { onDelete: 'set null' }),
    /** Si es una respuesta, el comentario al que responde */
    parentId: text().references((): AnyPgColumn => comment.id, { onDelete: 'cascade' }),
    text: text().notNull(),
    status: contentStatus().notNull().default('publicada'),
    /** Cuándo se eliminó: a los 90 días se borra del todo (src/lib/contentRetention.ts) */
    deletedAt: timestamp({ withTimezone: true }),
    /** La eliminó quien la escribió, no un admin: no se puede restaurar */
    deletedByAuthor: boolean().notNull().default(false),
    createdAt: createdAt(),
    editedAt: timestamp({ withTimezone: true }),
}, (t) => [
    index().on(t.reviewId, t.createdAt),
    index().on(t.parentId),
    index().on(t.authorId),
]);

// ---------- Favs: una tabla por tipo, así cada fav apunta a algo que existe ----------

export const favReview = pgTable('fav_review', {
    userId: text().notNull().references(() => user.id, { onDelete: 'cascade' }),
    reviewId: text().notNull().references(() => review.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
}, (t) => [primaryKey({ columns: [t.userId, t.reviewId] }), index().on(t.reviewId)]);

export const favComment = pgTable('fav_comment', {
    userId: text().notNull().references(() => user.id, { onDelete: 'cascade' }),
    commentId: text().notNull().references(() => comment.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
}, (t) => [primaryKey({ columns: [t.userId, t.commentId] }), index().on(t.commentId)]);

export const favArtist = pgTable('fav_artist', {
    userId: text().notNull().references(() => user.id, { onDelete: 'cascade' }),
    artistId: text().notNull().references(() => artist.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
}, (t) => [primaryKey({ columns: [t.userId, t.artistId] }), index().on(t.artistId)]);

export const favAlbum = pgTable('fav_album', {
    userId: text().notNull().references(() => user.id, { onDelete: 'cascade' }),
    albumId: text().notNull().references(() => album.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
}, (t) => [primaryKey({ columns: [t.userId, t.albumId] }), index().on(t.albumId)]);

export const favSong = pgTable('fav_song', {
    userId: text().notNull().references(() => user.id, { onDelete: 'cascade' }),
    songId: text().notNull().references(() => song.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
}, (t) => [primaryKey({ columns: [t.userId, t.songId] }), index().on(t.songId)]);

// ---------- Seguidores, bloqueos y top 4 ----------

export const followStatus = pgEnum('follow_status', ['pendiente', 'aceptada']);

/** pendiente = solicitud a una cuenta privada */
export const follow = pgTable('follow', {
    followerId: text().notNull().references(() => user.id, { onDelete: 'cascade' }),
    followingId: text().notNull().references(() => user.id, { onDelete: 'cascade' }),
    status: followStatus().notNull().default('aceptada'),
    createdAt: createdAt(),
}, (t) => [
    primaryKey({ columns: [t.followerId, t.followingId] }),
    check('follow_not_self', sql`${t.followerId} <> ${t.followingId}`),
    index().on(t.followingId),
]);

/** Seguir a un artista (también los elegidos en el onboarding); notify = "Avisarme de novedades" */
export const artistFollow = pgTable('artist_follow', {
    userId: text().notNull().references(() => user.id, { onDelete: 'cascade' }),
    artistId: text().notNull().references(() => artist.id, { onDelete: 'cascade' }),
    notify: boolean().notNull().default(false),
    createdAt: createdAt(),
}, (t) => [primaryKey({ columns: [t.userId, t.artistId] }), index().on(t.artistId)]);

export const block = pgTable('block', {
    blockerId: text().notNull().references(() => user.id, { onDelete: 'cascade' }),
    blockedId: text().notNull().references(() => user.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
}, (t) => [
    primaryKey({ columns: [t.blockerId, t.blockedId] }),
    check('block_not_self', sql`${t.blockerId} <> ${t.blockedId}`),
    index().on(t.blockedId),
]);

/** Las 4 canciones del perfil; un hueco vacío es que no hay fila para esa posición */
export const topSong = pgTable('top_song', {
    userId: text().notNull().references(() => user.id, { onDelete: 'cascade' }),
    position: smallint().notNull(),
    songId: text().notNull().references(() => song.id, { onDelete: 'cascade' }),
}, (t) => [
    primaryKey({ columns: [t.userId, t.position] }),
    check('top_song_position', sql`${t.position} between 1 and 4`),
    uniqueIndex('top_song_user_song').on(t.userId, t.songId),
]);

// ---------- Notificaciones ----------

export const notificationType = pgEnum('notification_type', [
    'comentario', 'respuesta', 'fav_review', 'fav_comentario', 'solicitud', 'nuevo_seguidor', 'nuevo_disco', 'moderacion', 'sugerencia', 'legal', 'admin',
]);

export const notification = pgTable('notification', {
    id: id(),
    /** Quien la recibe */
    userId: text().notNull().references(() => user.id, { onDelete: 'cascade' }),
    /** Quien la provoca; null en los discos nuevos de un artista y en lo que manda RVWD (moderación, sugerencias, textos legales y avisos del panel) */
    actorId: text().references(() => user.id, { onDelete: 'cascade' }),
    type: notificationType().notNull(),
    reviewId: text().references(() => review.id, { onDelete: 'cascade' }),
    commentId: text().references(() => comment.id, { onDelete: 'cascade' }),
    /** El disco nuevo de un artista con avisos activados */
    albumId: text().references(() => album.id, { onDelete: 'cascade' }),
    /** Solo en los de moderación: la acción que lo provoca */
    logId: text().references((): AnyPgColumn => moderationLog.id, { onDelete: 'cascade' }),
    /** La sugerencia que ha cambiado de estado */
    inboxId: text().references((): AnyPgColumn => inboxMessage.id, { onDelete: 'cascade' }),
    /** Lo que distingue un aviso de otro cuando no hay fila a la que apuntar: "rules 2026-12-26T10:00:00Z" */
    eventKey: text(),
    /** A dónde lleva, en los de textos legales y los del panel */
    link: text(),
    /** El texto que se enseña en los que manda RVWD */
    message: text(),
    read: boolean().notNull().default(false),
    /** A los 30 días se borra */
    readAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
}, (t) => [
    index().on(t.userId, t.createdAt),
    // El mismo aviso no se repite aunque se quite y se vuelva a poner un fav
    unique('notification_once').on(t.userId, t.actorId, t.type, t.reviewId, t.commentId, t.albumId, t.logId, t.inboxId, t.eventKey).nullsNotDistinct(),
]);
