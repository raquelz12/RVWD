// Leer RVWs: quién puede ver cada una y cuáles cuentan en las notas. Solo para el servidor.
import 'server-only';
import { and, asc, desc, eq, sql, type SQL } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { db } from '@/db';
import { album, artist, review, song, user } from '@/db/schema';
import type { ReviewSort } from '@/app/lib/reviewPages';
import type { MediaType, Review, ReviewSummary } from '@/types/music';
import { artistPicture, toArtistPictureUrl } from './catalog/artistPicture';
import { visibleComment } from './commentVisibility';
import { toCoverUrl } from './catalog/coverUrl';
import { toDay } from './dates';
import { followStateOf } from './followState';

const EXCERPT_LENGTH = 300;

/** La columna de review según lo reseñado */
export const TARGET_COLUMN = { artista: review.artistId, album: review.albumId, cancion: review.songId } as const;

/**
 * Las que cuentan en notas medias y contadores (también las de cuentas privadas), para la tabla review con alias r.
 * No cuentan las retiradas ni las de quien ha eliminado su cuenta pidiendo borrar también su contenido
 */
export const COUNTED = `r.status = 'publicada' and not exists (
    select 1 from "user" u where u.id = r.author_id and u.deactivated_at is not null and u.delete_content
)`;

/** Las que puede ver esa persona (null = sin sesión). Las de cuentas privadas, solo su autor y sus seguidores
 *  aceptados; si se elimina la cuenta, nadie */
const visibleTo = (viewerId: string | null): SQL => sql`(
    ${review.status} = 'publicada' and (
        (${review.authorId} is null and not ${review.authorWasPrivate})
        or ${review.authorId} = ${viewerId}::text
        or (
            (${user.deactivatedAt} is null or (${user.privacy} = 'publica' and not ${user.deleteContent}))
            and (${user.privacy} = 'publica' or exists (
                select 1 from follow f
                where f.following_id = ${review.authorId} and f.follower_id = ${viewerId}::text and f.status = 'aceptada'
            ))
        )
    )
)`;

export const favs = sql<number>`(select count(*)::int from fav_review f where f.review_id = "review"."id")`;

const songAlbum = alias(album, 'song_album');

export async function findReviews(
    viewerId: string | null,
    where: SQL | undefined,
    { orderBy, limit, offset = 0 }: { orderBy: SQL[]; limit: number; offset?: number },
): Promise<Review[]> {
    const rows = await db
        .select({
            id: review.id,
            authorId: review.authorId,
            username: user.username,
            userImage: user.image,
            privacy: user.privacy,
            follow: followStateOf(viewerId),
            deactivatedAt: user.deactivatedAt,
            artistReviewed: review.artistId,
            artistId: artist.id,
            artistName: artist.name,
            artistNames: sql<string>`coalesce(${album.credit}, ${song.credit}, ${artist.name})`,
            artistPicture,
            albumId: review.albumId,
            albumName: album.name,
            albumCover: album.coverUrl,
            songId: review.songId,
            songName: song.name,
            songCover: songAlbum.coverUrl,
            pageScore: sql<number | null>`(
                select round(avg(r.score), 1)::float from review r
                where (r.artist_id = "review"."artist_id" or r.album_id = "review"."album_id" or r.song_id = "review"."song_id")
                    and ${sql.raw(COUNTED)}
            )`,
            score: review.score,
            title: review.title,
            text: review.text,
            createdAt: review.createdAt,
            editedAt: review.editedAt,
            comments: sql<number>`(select count(*)::int from comment c where c.review_id = "review"."id" and ${visibleComment('c')})`,
            favs,
            isFaved: sql<boolean>`exists (select 1 from fav_review f where f.review_id = "review"."id" and f.user_id = ${viewerId}::text)`,
        })
        .from(review)
        .leftJoin(user, eq(user.id, review.authorId))
        .leftJoin(album, eq(album.id, review.albumId))
        .leftJoin(song, eq(song.id, review.songId))
        .leftJoin(songAlbum, eq(songAlbum.id, song.albumId))
        .innerJoin(artist, sql`${artist.id} = coalesce(${review.artistId}, ${album.artistId}, ${song.artistId})`)
        .where(and(visibleTo(viewerId), where))
        .orderBy(...orderBy)
        .limit(limit)
        .offset(offset);

    return rows.map((row) => {
        const owner = { id: row.artistId, name: row.artistName, pictureUrl: toArtistPictureUrl(row.artistPicture) };
        const base = { score: row.pageScore, artist: owner, artistNames: row.artistNames };
        // Quien ha cerrado su cuenta sale como "usuario eliminado" desde el primer día
        const hasAuthor = row.authorId !== null && row.deactivatedAt === null;
        return {
            id: row.id,
            author: hasAuthor
                ? { id: row.authorId!, username: row.username ?? '', pictureUrl: row.userImage ?? '/default-avatar.svg', isPrivate: row.privacy === 'privada', follow: row.follow }
                : null,
            isFaved: row.isFaved,
            isOwn: viewerId !== null && row.authorId === viewerId,
            target: row.albumId !== null
                ? { ...base, type: 'album', id: row.albumId, name: row.albumName ?? '', imageUrl: toCoverUrl(row.albumCover) }
                : row.songId !== null
                    ? { ...base, type: 'cancion', id: row.songId, name: row.songName ?? '', imageUrl: toCoverUrl(row.songCover) }
                    : { ...base, type: 'artista', id: owner.id, name: owner.name, imageUrl: owner.pictureUrl, artist: null, artistNames: null },
            score: row.score,
            title: row.title,
            text: row.text,
            day: toDay(row.createdAt),
            createdAt: row.createdAt.toISOString(),
            editedAt: row.editedAt?.toISOString() ?? null,
            stats: { comments: row.comments, favs: row.favs },
        };
    });
}

/** Las que ve cualquiera, con lo justo para el mapa del sitio (Google admite 50.000 direcciones) */
export async function getPublicReviewLinks(): Promise<{ id: string; type: MediaType; targetId: string; changedAt: Date }[]> {
    const rows = await db
        .select({ id: review.id, artistId: review.artistId, albumId: review.albumId, songId: review.songId, createdAt: review.createdAt, editedAt: review.editedAt })
        .from(review)
        .leftJoin(user, eq(user.id, review.authorId))
        .where(visibleTo(null))
        .orderBy(desc(review.createdAt))
        .limit(20_000);
    return rows.map(({ id, artistId, albumId, songId, createdAt, editedAt }) => ({
        id,
        type: albumId ? 'album' : songId ? 'cancion' : 'artista',
        // La base de datos asegura que hay una de las tres
        targetId: (albumId ?? songId ?? artistId)!,
        changedAt: editedAt ?? createdAt,
    }));
}

export const toSummary = ({ text, ...rest }: Review): ReviewSummary => ({ ...rest, excerpt: text.slice(0, EXCERPT_LENGTH) });

/** null si no existe, está retirada o esa persona no puede verla */
export async function getReview(id: string, viewerId: string | null): Promise<Review | null> {
    const [found] = await findReviews(viewerId, eq(review.id, id), { orderBy: [asc(review.id)], limit: 1 });
    return found ?? null;
}

/** La tuya de ese artista, disco o canción, si tienes */
export async function getMyReviewOf(type: MediaType, targetId: string, userId: string): Promise<Review | null> {
    const [found] = await findReviews(
        userId,
        and(eq(review.authorId, userId), eq(TARGET_COLUMN[type], targetId)),
        { orderBy: [asc(review.id)], limit: 1 },
    );
    return found ?? null;
}

/** Las destacadas de una ficha: con más favs y, a igualdad, las más recientes */
export async function getTopReviews(type: MediaType, targetId: string, viewerId: string | null, limit: number): Promise<ReviewSummary[]> {
    const found = await findReviews(viewerId, eq(TARGET_COLUMN[type], targetId), {
        orderBy: [desc(favs), desc(review.createdAt)],
        limit,
    });
    return found.map(toSummary);
}

const SORTS: Record<ReviewSort, SQL[]> = {
    recientes: [desc(review.createdAt)],
    antiguas: [asc(review.createdAt)],
    alta_nota: [desc(review.score), desc(review.createdAt)],
    baja_nota: [asc(review.score), desc(review.createdAt)],
};

/** Las publicadas por esa persona, pueda verlas o no quien mira */
export const countReviewsBy = (authorId: string) =>
    db.$count(review, and(eq(review.authorId, authorId), eq(review.status, 'publicada')));

/** Las de esa persona que puede ver quien mira */
export const getReviewsBy = (authorId: string, viewerId: string | null, { sort = 'recientes', limit, offset }: { sort?: ReviewSort; limit: number; offset?: number }) =>
    findReviews(viewerId, eq(review.authorId, authorId), { orderBy: SORTS[sort], limit, offset });
