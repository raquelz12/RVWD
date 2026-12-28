// Lo que enseñan el feed y la portada. Solo para el servidor.
import 'server-only';
import { and, desc, eq, gt, ne, sql, type SQL } from 'drizzle-orm';
import { db } from '@/db';
import { album, artist, review, user } from '@/db/schema';
import type { FeedFilter } from '@/app/lib/feedPages';
import type { FollowListUser } from '@/app/lib/users';
import type { AlbumSummary, ArtistSummary, MediaType, ReviewSummary } from '@/types/music';
import { artistPicture, toArtistPictureUrl } from './catalog/artistPicture';
import { toCoverUrl } from './catalog/coverUrl';
import { isUniqueAlbum } from './catalog/uniqueAlbum';
import { COUNTED, favs, findReviews, toSummary } from './reviews';
import { isActive, listColumns, toListUser } from './users';

/** Las filas de RVWs destacadas son de 3; el carrusel de la portada, de 4 */
const ROW = 3;
const HOME_REVIEWS = 4;
const TOP_WEEK = 3;
const SUGGESTED_ARTISTS = 4;
const SIMILAR_USERS = 4;
const SUGGESTED_REVIEWS = 5;
const RELEASES = 6;
const RELEASE_DAYS = 90;

const newest = [desc(review.createdAt), desc(review.id)];
const isNotOwn = (userId: string) => sql`${review.authorId} is distinct from ${userId}`;

/** RVWs de un artista que sigue, o de sus discos y canciones (en findReviews, artist es siempre el dueño de lo reseñado) */
const isAboutFollowedArtist = (userId: string) =>
    sql`${artist.id} in (select af.artist_id from artist_follow af where af.user_id = ${userId})`;
const isByFollowed = (userId: string) =>
    sql`${review.authorId} in (select f.following_id from follow f where f.follower_id = ${userId} and f.status = 'aceptada')`;

/** Las de "Para ti": de gente y de artistas que sigue, sin las suyas */
const isForUser = (userId: string) =>
    and(isNotOwn(userId), sql`(${isByFollowed(userId)} or ${isAboutFollowedArtist(userId)})`);

export const getFeedReviews = (userId: string, limit: number) =>
    findReviews(userId, isForUser(userId), { orderBy: newest, limit });

/** Si se ha publicado alguna de "Para ti" después de ese momento */
export async function hasNewReviews(userId: string, since: Date): Promise<boolean> {
    const found = await findReviews(userId, and(isForUser(userId), gt(review.createdAt, since)), { orderBy: newest, limit: 1 });
    return found.length > 0;
}

/** Las que tienen más favs, entre las de artistas que sigue */
export async function getFavoriteReviews(userId: string): Promise<ReviewSummary[]> {
    const found = await findReviews(userId, and(isNotOwn(userId), isAboutFollowedArtist(userId), sql`${favs} > 0`), {
        orderBy: [desc(favs), ...newest],
        limit: ROW,
    });
    return found.map(toSummary);
}

/** Las que han recibido más favs en los últimos 7 días */
export async function getWeekFavoriteReviews(userId: string): Promise<ReviewSummary[]> {
    const weekFavs = sql`(
        select count(*) from fav_review f where f.review_id = "review"."id" and f.created_at > now() - interval '7 days'
    )`;
    const found = await findReviews(userId, sql`${weekFavs} > 0`, { orderBy: [desc(weekFavs), ...newest], limit: ROW });
    return found.map(toSummary);
}

/** De gente que no sigue, sobre los artistas que sí */
export const getSuggestedReviews = (userId: string) =>
    findReviews(userId, and(
        isNotOwn(userId),
        sql`${review.authorId} is not null`,
        sql`not ${isByFollowed(userId)}`,
        isAboutFollowedArtist(userId),
    ), { orderBy: [desc(favs), ...newest], limit: SUGGESTED_REVIEWS });

/** Las últimas públicas, para quien no ha iniciado sesión */
export async function getPublicReviews(): Promise<ReviewSummary[]> {
    const found = await findReviews(null, undefined, { orderBy: newest, limit: HOME_REVIEWS });
    return found.map(toSummary);
}

/** Los que sigue la gente que comparte artistas con él; si faltan, los más seguidos */
export async function getSuggestedArtists(userId: string): Promise<(ArtistSummary & { score: number | null })[]> {
    const { rows } = await db.execute<{ id: string; name: string; picture: string | null; score: number | null }>(sql`
        with mine as (
            select artist_id from artist_follow where user_id = ${userId}
        ), similar_users as (
            select distinct user_id from artist_follow
            where artist_id in (select artist_id from mine) and user_id <> ${userId}
        )
        select artist.id, artist.name, ${artistPicture} as picture, (
            select round(avg(r.score), 1)::float from review r where r.artist_id = artist.id and ${sql.raw(COUNTED)}
        ) as score
        from artist
        inner join (
            select artist_id, count(*) filter (where user_id in (select user_id from similar_users)) as shared, count(*) as total
            from artist_follow
            where artist_id not in (select artist_id from mine)
            group by artist_id
        ) liked on liked.artist_id = artist.id
        order by liked.shared desc, liked.total desc, artist.name, artist.id
        limit ${SUGGESTED_ARTISTS}
    `);
    return rows.map((row) => ({ id: row.id, name: row.name, pictureUrl: toArtistPictureUrl(row.picture), score: row.score }));
}

/** Quienes siguen a más artistas de los suyos. Las cuentas privadas no salen: se sabría a quién siguen */
export async function getSimilarUsers(userId: string): Promise<FollowListUser[]> {
    const shared = sql<number>`(
        select count(*) from artist_follow theirs
        inner join artist_follow mine on mine.artist_id = theirs.artist_id and mine.user_id = ${userId}
        where theirs.user_id = "user"."id"
    )`;
    const rows = await db
        .select(listColumns(userId))
        .from(user)
        .where(and(
            ne(user.id, userId),
            isActive,
            eq(user.privacy, 'publica'),
            sql`not exists (select 1 from follow f where f.follower_id = ${userId} and f.following_id = "user"."id")`,
            sql`${shared} > 0`,
        ))
        .orderBy(desc(shared), user.username)
        .limit(SIMILAR_USERS);
    return rows.map((row) => toListUser(row, userId));
}

/** Discos de los últimos meses: primero los de los artistas que sigue y, si faltan, los del resto */
export async function getNewReleases(userId: string): Promise<AlbumSummary[]> {
    const isFollowed = sql`exists (select 1 from artist_follow af where af.user_id = ${userId} and af.artist_id = "album"."artist_id")`;
    const rows = await db
        .select({
            id: album.id,
            type: album.type,
            name: album.name,
            coverUrl: album.coverUrl,
            releaseDate: album.releaseDate,
            artistNames: sql<string>`coalesce(${album.credit}, ${artist.name})`,
            artistId: artist.id,
            artistName: artist.name,
            artistPicture,
        })
        .from(album)
        .innerJoin(artist, eq(artist.id, album.artistId))
        // Los anunciados que aún no han salido no cuentan
        .where(and(sql`${album.releaseDate} between current_date - ${RELEASE_DAYS}::int and current_date`, isUniqueAlbum))
        .orderBy(desc(isFollowed), desc(album.releaseDate), album.id)
        .limit(RELEASES);
    return rows.map(({ artistId, artistName, artistPicture: picture, ...row }) => ({
        ...row,
        coverUrl: toCoverUrl(row.coverUrl),
        score: null,
        artist: { id: artistId, name: artistName, pictureUrl: toArtistPictureUrl(picture) },
    }));
}

export interface WeekTopItem {
    type: MediaType;
    id: string;
    /** Con el tipo de disco, para la etiqueta de la tarjeta */
    card: 'album' | 'ep' | 'single' | 'cancion' | 'artista';
    title: string;
    /** Vacío si es un artista */
    artist: string;
    imageUrl: string;
    score: number | null;
}

const FILTER_COLUMN: Record<Exclude<FeedFilter, 'todo'>, SQL> = {
    canciones: sql`r.song_id`,
    albumes: sql`r.album_id`,
    artistas: sql`r.artist_id`,
};

/** Lo que más RVWs ha recibido en 7 días y, a igualdad, lo de mejor nota */
export async function getWeekTop(filter: FeedFilter): Promise<WeekTopItem[]> {
    const { rows } = await db.execute<{
        artist_id: string | null; album_id: string | null; song_id: string | null;
        artist_name: string; picture: string | null;
        album_name: string | null; album_type: 'album' | 'ep' | 'single' | null; album_cover: string | null;
        song_name: string | null; song_cover: string | null; score: number | null;
    }>(sql`
        with week as (
            select r.artist_id, r.album_id, r.song_id, count(*) as rvws
            from review r
            where ${sql.raw(COUNTED)} and r.created_at > now() - interval '7 days'
                ${filter === 'todo' ? sql`` : sql`and ${FILTER_COLUMN[filter]} is not null`}
            group by r.artist_id, r.album_id, r.song_id
        )
        select week.artist_id, week.album_id, week.song_id,
            artist.name as artist_name, ${artistPicture} as picture,
            album.name as album_name, album.type as album_type, album.cover_url as album_cover,
            song.name as song_name, song_album.cover_url as song_cover,
            (
                select round(avg(r.score), 1)::float from review r
                where (r.artist_id = week.artist_id or r.album_id = week.album_id or r.song_id = week.song_id) and ${sql.raw(COUNTED)}
            ) as score
        from week
        left join album on album.id = week.album_id
        left join song on song.id = week.song_id
        left join album song_album on song_album.id = song.album_id
        inner join artist on artist.id = coalesce(week.artist_id, album.artist_id, song.artist_id)
        order by week.rvws desc, score desc nulls last, artist.name, coalesce(album.name, song.name)
        limit ${TOP_WEEK}
    `);
    return rows.map((row) => {
        const base = { artist: row.artist_name, score: row.score };
        if (row.album_id !== null) {
            return { ...base, type: 'album', id: row.album_id, card: row.album_type ?? 'album', title: row.album_name ?? '', imageUrl: toCoverUrl(row.album_cover) };
        }
        if (row.song_id !== null) {
            return { ...base, type: 'cancion', id: row.song_id, card: 'cancion', title: row.song_name ?? '', imageUrl: toCoverUrl(row.song_cover) };
        }
        return { ...base, type: 'artista', id: row.artist_id!, card: 'artista', title: row.artist_name, artist: '', imageUrl: toArtistPictureUrl(row.picture) };
    });
}
