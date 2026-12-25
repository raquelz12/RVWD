// Leer usuarios: perfiles públicos, seguidores, solicitudes y buscador. Solo para el servidor.
import 'server-only';
import { cache } from 'react';
import { and, desc, eq, ne, sql, type SQL } from 'drizzle-orm';
import { db } from '@/db';
import { follow, user } from '@/db/schema';
import { isLongEnough, type SearchHit } from '@/app/lib/search';
import { userHref, usernameSlug, type FollowListUser, type FollowRequest, type FollowState, type ProfileUser } from '@/app/lib/users';
import { fold } from '@/utils/fold';
import { followStateOf } from './followState';
import { foldedText } from './foldedText';
import { countReviewsBy } from './reviews';
import { EMPTY_TOP, getTopSongs } from './topSongs';

const DEFAULT_AVATAR = '/default-avatar.svg';

/** Ni cerrada por su dueño ni suspendida o baneada por un admin. Las demás no salen en listas ni en el buscador */
export const isActive = sql<boolean>`(
    ${user.deactivatedAt} is null
    and not (${user.banned} and (${user.banExpires} is null or ${user.banExpires} > now()))
)`;

/** Nombre y apellidos, o null si ha elegido enseñar solo su @usuario */
const publicName = sql<string | null>`case when ${user.showFullName} then concat_ws(' ', ${user.name}, ${user.lastName}) end`;

export const listColumns = (viewerId: string | null) => ({
    id: user.id,
    username: user.username,
    name: publicName,
    image: user.image,
    privacy: user.privacy,
    follow: followStateOf(viewerId),
});

interface ListRow { id: string; username: string; name: string | null; image: string | null; privacy: string; follow: FollowState }

export const toListUser = (row: ListRow, viewerId: string | null): FollowListUser => ({
    id: row.id,
    username: `@${row.username}`,
    name: row.name || null,
    avatarUrl: row.image ?? DEFAULT_AVATAR,
    isPrivate: row.privacy === 'privada',
    follow: row.follow,
    isSelf: row.id === viewerId,
});

/** Seguidores y seguidos aceptados, sin contar las cuentas cerradas */
export async function getFollowCounts(userId: string): Promise<{ followers: number; following: number }> {
    const count = (own: SQL, other: SQL) => sql<number>`(
        select count(*)::int from follow f inner join "user" on "user"."id" = ${other}
        where ${own} = ${userId} and f.status = 'aceptada' and ${isActive}
    )`;
    const { rows } = await db.execute<{ followers: number; following: number }>(sql`select
        ${count(sql`f.following_id`, sql`f.follower_id`)} as followers,
        ${count(sql`f.follower_id`, sql`f.following_id`)} as following`);
    return rows[0];
}

/** El perfil que ve esa persona, por el trozo de la URL (con o sin @, sin distinguir mayúsculas). null si no existe */
export const findProfile = cache(async (slug: string, viewerId: string | null): Promise<ProfileUser | null> => {
    const [row] = await db
        .select({ ...listColumns(viewerId), bio: user.bio, isActive })
        .from(user)
        .where(eq(user.username, usernameSlug(slug).toLowerCase()));
    if (!row) return null;
    const base = toListUser(row, viewerId);
    const canSee = row.isActive && (!base.isPrivate || base.follow === 'siguiendo' || base.isSelf);
    // Lo que no puede ver no se manda al navegador
    if (!row.isActive) {
        return {
            ...base, name: null, avatarUrl: DEFAULT_AVATAR, isActive: false, canSee, bio: '',
            stats: { followers: 0, following: 0, rvws: 0 }, topSongs: EMPTY_TOP,
        };
    }
    const [counts, rvws, topSongs] = await Promise.all([
        getFollowCounts(row.id),
        countReviewsBy(row.id),
        canSee ? getTopSongs(row.id) : EMPTY_TOP,
    ]);
    return { ...base, isActive: true, canSee, bio: canSee ? row.bio : '', stats: { ...counts, rvws }, topSongs };
});

/** Los más recientes primero. Uno más de los pedidos si hay más */
async function listFollows(userId: string, side: 'followers' | 'following', viewerId: string | null, limit: number) {
    const [own, other] = side === 'followers' ? [follow.followingId, follow.followerId] : [follow.followerId, follow.followingId];
    const rows = await db
        .select(listColumns(viewerId))
        .from(follow)
        .innerJoin(user, eq(user.id, other))
        .where(and(eq(own, userId), eq(follow.status, 'aceptada'), isActive))
        .orderBy(desc(follow.createdAt), user.id)
        .limit(limit);
    return rows.map((row) => toListUser(row, viewerId));
}

/** Quién le sigue */
export const getFollowers = (userId: string, viewerId: string | null, limit: number) => listFollows(userId, 'followers', viewerId, limit);

/** A quién sigue */
export const getFollowing = (userId: string, viewerId: string | null, limit: number) => listFollows(userId, 'following', viewerId, limit);

/** Quién ha pedido seguirle y sigue esperando */
export async function getFollowRequests(userId: string): Promise<FollowRequest[]> {
    const rows = await db
        .select({ userId: user.id, username: user.username, image: user.image, date: follow.createdAt })
        .from(follow)
        .innerJoin(user, eq(user.id, follow.followerId))
        .where(and(eq(follow.followingId, userId), eq(follow.status, 'pendiente'), isActive))
        .orderBy(desc(follow.createdAt));
    return rows.map((row) => ({
        userId: row.userId,
        username: `@${row.username}`,
        avatarUrl: row.image ?? DEFAULT_AVATAR,
        date: row.date.toISOString(),
    }));
}

/** El usuario al que se quiere seguir, o null si no existe, no está activo o eres tú */
export async function findFollowable(targetId: string, userId: string): Promise<{ isPrivate: boolean } | null> {
    const [row] = await db
        .select({ privacy: user.privacy })
        .from(user)
        .where(and(eq(user.id, targetId), ne(user.id, userId), isActive));
    return row ? { isPrivate: row.privacy === 'privada' } : null;
}

/** Por @usuario (con o sin la @) y por nombre, si lo enseñan */
export async function searchUsers(rawQuery: string, limit: number): Promise<SearchHit[]> {
    const query = fold(usernameSlug(rawQuery.trim())).replace(/\s+/g, ' ');
    if (!isLongEnough(query)) return [];
    const name = foldedText(sql`coalesce(${publicName}, '')`);
    const rows = await db
        .select({ id: user.id, username: user.username, name: publicName, image: user.image })
        .from(user)
        .where(and(isActive, sql`(strpos(${user.username}, ${query}) > 0 or strpos(${name}, ${query}) > 0)`))
        // Primero los que empiezan por lo buscado
        .orderBy(sql`not (starts_with(${user.username}, ${query}) or starts_with(${name}, ${query}))`, user.username)
        .limit(limit);
    return rows.map((row) => ({
        id: row.id,
        key: `usuario-${row.id}`,
        type: 'usuarios',
        title: row.name || `@${row.username}`,
        sub: `@${row.username}`,
        imageUrl: row.image ?? DEFAULT_AVATAR,
        href: userHref(row.username),
    }));
}
