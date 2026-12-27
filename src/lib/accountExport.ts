// Descargar mis datos (Ajustes): todo lo que hay guardado de una cuenta. Solo para el servidor.
// No salen contraseñas ni claves, las notas internas de los admin ni quién ha denunciado a esta persona.
import 'server-only';
import { and, asc, desc, eq, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { db } from '@/db';
import {
    account, album, artist, artistFollow, block, comment, favAlbum, favArtist, favComment, favReview, favSong, follow, inboxActivity,
    inboxMessage, report, review, sanction, session, song, topSong, user,
} from '@/db/schema';
import { sanctionReasonLabel } from '@/app/lib/adminModeration';
import { commentHref } from '@/app/lib/commentRules';
import { categoryLabel } from '@/app/lib/inbox';
import { REPORT_REASONS } from '@/app/lib/reports';
import { isActive } from './users';

const pageUrl = (path: string) => `${process.env.BETTER_AUTH_URL ?? ''}${path}`;
const reviewUrl = (id: string) => pageUrl(`/reviews/${id}`);

/** El artista del disco o de la canción reseñados */
const by = alias(artist, 'by_artist');

const getReviews = (userId: string) =>
    db.select({
        id: review.id, artist: artist.name, album: album.name, song: song.name, by: by.name, score: review.score, title: review.title,
        text: review.text, status: review.status, createdAt: review.createdAt, editedAt: review.editedAt, deletedAt: review.deletedAt,
    }).from(review)
        .leftJoin(artist, eq(artist.id, review.artistId))
        .leftJoin(album, eq(album.id, review.albumId))
        .leftJoin(song, eq(song.id, review.songId))
        .leftJoin(by, sql`${by.id} = coalesce(${album.artistId}, ${song.artistId})`)
        .where(eq(review.authorId, userId)).orderBy(desc(review.createdAt));

/** Las respuestas de los admin; las notas internas y los cambios de estado no */
const getReplies = (userId: string) =>
    db.select({ messageId: inboxActivity.messageId, texto: inboxActivity.text, fecha: inboxActivity.createdAt }).from(inboxActivity)
        .innerJoin(inboxMessage, eq(inboxMessage.id, inboxActivity.messageId))
        .where(and(eq(inboxMessage.userId, userId), eq(inboxActivity.kind, 'respuesta'))).orderBy(asc(inboxActivity.createdAt));

/** A quién sigue o quién le sigue. Las cuentas cerradas o baneadas no salen, como en la web */
const getFollows = (userId: string, side: 'followers' | 'following') => {
    const [mine, other] = side === 'followers' ? [follow.followingId, follow.followerId] : [follow.followerId, follow.followingId];
    return db.select({ usuario: user.username, estado: follow.status, fecha: follow.createdAt }).from(follow)
        .innerJoin(user, eq(user.id, other))
        .where(and(eq(mine, userId), isActive)).orderBy(desc(follow.createdAt));
};

export async function getAccountExport(userId: string) {
    const [
        [row], logins, reviews, comments, favReviews, favComments, favArtists, favAlbums, favSongs,
        followers, following, artists, top, blocks, reports, sanctions, messages, replies, sessions,
    ] = await Promise.all([
        db.select().from(user).where(eq(user.id, userId)),
        db.select({ provider: account.providerId }).from(account).where(eq(account.userId, userId)),
        getReviews(userId),
        db.select().from(comment).where(eq(comment.authorId, userId)).orderBy(desc(comment.createdAt)),
        db.select({ id: favReview.reviewId, fecha: favReview.createdAt }).from(favReview)
            .where(eq(favReview.userId, userId)).orderBy(desc(favReview.createdAt)),
        db.select({ id: favComment.commentId, reviewId: comment.reviewId, fecha: favComment.createdAt }).from(favComment)
            .innerJoin(comment, eq(comment.id, favComment.commentId))
            .where(eq(favComment.userId, userId)).orderBy(desc(favComment.createdAt)),
        db.select({ nombre: artist.name, fecha: favArtist.createdAt }).from(favArtist)
            .innerJoin(artist, eq(artist.id, favArtist.artistId))
            .where(eq(favArtist.userId, userId)).orderBy(desc(favArtist.createdAt)),
        db.select({ nombre: album.name, artista: artist.name, fecha: favAlbum.createdAt }).from(favAlbum)
            .innerJoin(album, eq(album.id, favAlbum.albumId)).innerJoin(artist, eq(artist.id, album.artistId))
            .where(eq(favAlbum.userId, userId)).orderBy(desc(favAlbum.createdAt)),
        db.select({ nombre: song.name, artista: artist.name, fecha: favSong.createdAt }).from(favSong)
            .innerJoin(song, eq(song.id, favSong.songId)).innerJoin(artist, eq(artist.id, song.artistId))
            .where(eq(favSong.userId, userId)).orderBy(desc(favSong.createdAt)),
        getFollows(userId, 'followers'),
        getFollows(userId, 'following'),
        db.select({ nombre: artist.name, avisarDeNovedades: artistFollow.notify, fecha: artistFollow.createdAt }).from(artistFollow)
            .innerJoin(artist, eq(artist.id, artistFollow.artistId))
            .where(eq(artistFollow.userId, userId)).orderBy(desc(artistFollow.createdAt)),
        db.select({ posicion: topSong.position, nombre: song.name, artista: artist.name }).from(topSong)
            .innerJoin(song, eq(song.id, topSong.songId)).innerJoin(artist, eq(artist.id, song.artistId))
            .where(eq(topSong.userId, userId)).orderBy(asc(topSong.position)),
        db.select({ usuario: user.username, fecha: block.createdAt }).from(block)
            .innerJoin(user, eq(user.id, block.blockedId))
            .where(eq(block.blockerId, userId)).orderBy(desc(block.createdAt)),
        db.select({
            tipo: report.targetType, usuario: user.username, reason: report.reason, detalles: report.details, estado: report.status, fecha: report.createdAt,
        }).from(report)
            .leftJoin(user, eq(user.id, report.reportedUserId))
            .where(eq(report.reporterId, userId)).orderBy(desc(report.createdAt)),
        db.select({ tipo: sanction.type, reason: sanction.reason, fecha: sanction.createdAt, caduca: sanction.expiresAt }).from(sanction)
            .where(eq(sanction.userId, userId)).orderBy(desc(sanction.createdAt)),
        db.select().from(inboxMessage)
            .where(eq(inboxMessage.userId, userId)).orderBy(desc(inboxMessage.createdAt)),
        getReplies(userId),
        db.select({ navegador: session.userAgent, ip: session.ipAddress, inicio: session.createdAt, ultimaActividad: session.updatedAt, caduca: session.expiresAt })
            .from(session).where(eq(session.userId, userId)).orderBy(desc(session.updatedAt)),
    ]);

    return {
        generado: new Date(),
        cuenta: {
            usuario: row.username,
            email: row.email,
            emailConfirmado: row.emailVerified,
            formasDeEntrar: logins.map(({ provider }) => (provider === 'credential' ? 'email y contraseña' : provider)),
            fechaDeAlta: row.createdAt,
            ultimoAcceso: row.lastLoginAt,
            ultimoCambioDeUsuario: row.usernameChangedAt,
            suspendidaHasta: row.suspendedUntil,
        },
        perfil: { nombre: [row.name, row.lastName].filter(Boolean).join(' '), biografia: row.bio, foto: row.image, top4: top },
        preferencias: { privacidad: row.privacy, mostrarNombreCompleto: row.showFullName, avisos: row.notificationPrefs, avisosDelPanel: row.adminPrefs ?? undefined },
        rvws: reviews.map((r) => ({
            enlace: reviewUrl(r.id),
            tipo: r.artist !== null ? 'artista' : r.album !== null ? 'disco' : 'canción',
            nombre: r.artist ?? r.album ?? r.song,
            artista: r.by ?? undefined,
            nota: r.score, titulo: r.title, texto: r.text, estado: r.status,
            publicada: r.createdAt, editada: r.editedAt, eliminada: r.deletedAt,
        })),
        comentarios: comments.map((c) => ({
            enlace: pageUrl(commentHref(c.reviewId, c.id)),
            texto: c.text, estado: c.status, publicado: c.createdAt, editado: c.editedAt, eliminado: c.deletedAt,
        })),
        favs: {
            rvws: favReviews.map(({ id, fecha }) => ({ enlace: reviewUrl(id), fecha })),
            comentarios: favComments.map(({ id, reviewId, fecha }) => ({ enlace: pageUrl(commentHref(reviewId, id)), fecha })),
            artistas: favArtists,
            discos: favAlbums,
            canciones: favSongs,
        },
        seguidores: followers,
        seguidos: following,
        artistasSeguidos: artists,
        bloqueos: blocks,
        denunciasEnviadas: reports.map(({ reason, ...rest }) => ({ ...rest, motivo: REPORT_REASONS.find((r) => r.value === reason)?.label ?? reason })),
        sancionesRecibidas: sanctions.map(({ reason, ...rest }) => ({ ...rest, motivo: sanctionReasonLabel(reason) })),
        mensajes: messages.map((m) => ({
            tipo: m.type, categoria: categoryLabel(m.type, m.category), nombre: m.name, email: m.email, mensaje: m.message, estado: m.status, fecha: m.createdAt,
            respuestas: replies.filter((r) => r.messageId === m.id).map(({ texto, fecha }) => ({ texto, fecha })),
        })),
        sesiones: sessions,
    };
}
