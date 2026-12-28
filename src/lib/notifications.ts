// Los avisos de la campana: crearlos (los de moderación, en src/lib/admin/moderate.ts), leerlos y borrarlos. Solo para el servidor.
import 'server-only';
import { and, eq, inArray, lt, sql } from 'drizzle-orm';
import { db } from '@/db';
import { notification } from '@/db/schema';
import { commentHref } from '@/app/lib/commentRules';
import { isFromSite, type NotificationItem, type NotificationKind } from '@/app/lib/notifications';
import { mediaHref } from '@/app/lib/reviewCard';
import { userHref } from '@/app/lib/users';
import { artistPicture, toArtistPictureUrl } from './catalog/artistPicture';
import { toCoverUrl } from './catalog/coverUrl';
import { isUniqueAlbum } from './catalog/uniqueAlbum';
import { emailNotice, PREFERENCE, type PersonKind } from './emailNotices';
import { isActive } from './users';

const DELETE_AFTER_DAYS = 30;
/** Discos que han salido hace menos de estos días. No más que DELETE_AFTER_DAYS: un aviso ya leído y borrado se repetiría */
const NEW_ALBUM_DAYS = 30;

interface NewNotification {
    /** Quien lo recibe; sin él (cuenta cerrada) no se hace nada */
    userId: string | null | undefined;
    actorId: string;
    type: PersonKind;
    reviewId?: string;
    commentId?: string;
}

/** Avisa por la campana y por correo, según lo que esa persona tenga activado. Se llama dentro de after(): si falla, lo demás ya está guardado */
export async function notify({ userId, actorId, type, reviewId, commentId }: NewNotification): Promise<void> {
    if (!userId || userId === actorId) return;
    try {
        const { rows } = await db.execute<{ repeated: boolean }>(sql`
            with receiver as (
                select u.id, coalesce((u.notification_prefs -> ${PREFERENCE[type]}::text ->> 'bell')::boolean, true) as bell
                from "user" u where u.id = ${userId} and u.deactivated_at is null
            ), created as (
                insert into notification (id, user_id, actor_id, type, review_id, comment_id)
                select gen_random_uuid()::text, id, ${actorId}, ${type}::notification_type, ${reviewId ?? null}::text, ${commentId ?? null}::text
                from receiver where bell
                on conflict do nothing
                returning id
            )
            select bell and not exists (select 1 from created) as repeated from receiver
        `);
        // La campana ya avisó de esto mismo (dejar de seguir y volver a seguir): por correo tampoco se repite
        if (rows[0]?.repeated) return;
    } catch (error) {
        console.error('No se ha podido crear un aviso', error);
    }
    // Aparte: si falla uno, el otro sale igual
    await emailNotice({ userId, actorId, type, reviewId, commentId }).catch((error) => console.error('No se ha podido mandar un aviso por correo', error));
}

/** Quita el aviso de algo que se ha deshecho. Los ya leídos se quedan, menos las solicitudes: así no se repiten al volver a hacerlo */
export async function forgetNotification({ userId, actorId, type, reviewId, commentId }: Omit<NewNotification, 'userId'> & { userId?: string }): Promise<void> {
    try {
        await db.delete(notification).where(and(
            eq(notification.actorId, actorId),
            eq(notification.type, type),
            userId === undefined ? undefined : eq(notification.userId, userId),
            reviewId === undefined ? undefined : eq(notification.reviewId, reviewId),
            commentId === undefined ? undefined : eq(notification.commentId, commentId),
            type === 'solicitud' ? undefined : eq(notification.read, false),
        ));
    } catch (error) {
        console.error('No se ha podido quitar un aviso', error);
    }
}

/** Avisa de los discos recién salidos a quien tiene la campana del artista. Los de antes de seguirle, no */
export async function notifyNewAlbums(): Promise<number> {
    const { rows } = await db.execute(sql`
        insert into notification (id, user_id, type, album_id)
        select gen_random_uuid()::text, af.user_id, 'nuevo_disco', album.id
        from artist_follow af
        inner join album on album.artist_id = af.artist_id
        inner join "user" u on u.id = af.user_id and u.deactivated_at is null
        where af.notify
            and album.release_date between current_date - ${NEW_ALBUM_DAYS}::int + 1 and current_date
            and album.release_date >= af.created_at::date
            and ${isUniqueAlbum}
        on conflict do nothing
        returning id
    `);
    return rows.length;
}

/** Un aviso para todas las cuentas abiertas. eventKey: con la misma no se repite */
export async function notifyEveryone({ message, link, eventKey }: { message: string; link: string; eventKey: string }): Promise<void> {
    await db.execute(sql`
        insert into notification (id, user_id, type, message, link, event_key)
        select gen_random_uuid()::text, u.id, 'legal', ${message}, ${link}, ${eventKey}
        from "user" u
        where u.deactivated_at is null and not u.banned
        on conflict do nothing
    `);
}

export async function deleteOldNotifications(): Promise<void> {
    await db.delete(notification).where(lt(notification.readAt, sql`now() - ${DELETE_AFTER_DAYS}::int * interval '1 day'`));
}

/** Los avisos de alguien que aún tienen sentido: no salen los de cuentas cerradas o baneadas ni los de algo eliminado */
const visibleOf = (userId: string) => sql`
    from notification n
    left join "user" on "user"."id" = n.actor_id
    left join review on review.id = n.review_id
    left join comment on comment.id = n.comment_id
    where n.user_id = ${userId}
        and (n.actor_id is null or ${isActive})
        and (n.review_id is null or review.status = 'publicada')
        and (n.comment_id is null or comment.status = 'publicada')`;

export async function countUnread(userId: string): Promise<number> {
    const { rows } = await db.execute<{ unread: number }>(sql`select count(*)::int as unread ${visibleOf(userId)} and not n.read`);
    return rows[0].unread;
}

/** Los más recientes primero. withRequests: false en la página, donde las solicitudes van en su propia columna */
export async function getNotifications(userId: string, limit: number, { withRequests }: { withRequests: boolean }): Promise<NotificationItem[]> {
    const { rows } = await db.execute<{
        id: string; type: NotificationKind; date: string; read: boolean;
        review_id: string | null; comment_id: string | null; username: string | null; image: string | null;
        title: string | null; cover: string | null; is_artist: boolean; picture: string | null;
        new_id: string | null; new_name: string | null; new_type: 'album' | 'ep' | 'single' | null; new_cover: string | null; artist_name: string | null; message: string | null; link: string | null;
    }>(sql`
        with shown as (
            select n.*, "user".username, "user".image, review.artist_id, review.album_id as reviewed_album_id, review.song_id
            ${visibleOf(userId)} ${withRequests ? sql`` : sql`and n.type <> 'solicitud'`}
            order by n.created_at desc, n.id
            limit ${limit}
        )
        select shown.id, shown.type, shown.read, shown.message, shown.link, shown.review_id, shown.comment_id, shown.username, shown.image,
            to_char(shown.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') as date,
            coalesce(reviewed.name, song.name, artist.name) as title,
            coalesce(reviewed.cover_url, song_album.cover_url) as cover,
            shown.artist_id is not null as is_artist,
            ${artistPicture} as picture,
            new_album.id as new_id, new_album.name as new_name, new_album.type as new_type, new_album.cover_url as new_cover,
            artist.name as artist_name
        from shown
        left join album reviewed on reviewed.id = shown.reviewed_album_id
        left join song on song.id = shown.song_id
        left join album song_album on song_album.id = song.album_id
        left join album new_album on new_album.id = shown.album_id
        left join artist on artist.id = coalesce(shown.artist_id, new_album.artist_id)
        order by shown.created_at desc, shown.id
    `);
    return rows.map((row) => {
        const base = { id: row.id, kind: row.type, date: row.date, read: row.read, albumType: row.new_type, message: row.message };
        if (isFromSite(row.type)) {
            return { ...base, from: 'RVWD', avatarUrl: '/logo.svg', title: '', coverUrl: null, href: row.link ?? (row.type === 'moderacion' ? '/rules' : '/suggestions') };
        }
        if (row.type === 'nuevo_disco') {
            return {
                ...base, from: row.artist_name ?? '', avatarUrl: toArtistPictureUrl(row.picture),
                title: row.new_name ?? '', coverUrl: toCoverUrl(row.new_cover), href: mediaHref('album', row.new_id ?? ''),
            };
        }
        const person = { ...base, from: `@${row.username}`, avatarUrl: row.image ?? '/default-avatar.svg' };
        if (row.review_id === null) {
            return { ...person, title: '', coverUrl: null, href: row.type === 'solicitud' ? '/notifications' : userHref(row.username ?? '') };
        }
        return {
            ...person,
            title: row.title ?? '',
            coverUrl: row.is_artist ? toArtistPictureUrl(row.picture) : toCoverUrl(row.cover),
            href: row.comment_id ? commentHref(row.review_id, row.comment_id) : `/reviews/${row.review_id}`,
        };
    });
}

/** Todos hasta esa fecha (la del último que ha visto): los que lleguen mientras tanto siguen sin leer */
export async function markAllRead(userId: string, until: Date): Promise<void> {
    await db
        .update(notification)
        .set({ read: true, readAt: new Date() })
        .where(and(
            eq(notification.userId, userId),
            eq(notification.read, false),
            // La fecha que tiene el navegador va sin microsegundos
            sql`date_trunc('milliseconds', ${notification.createdAt}) <= ${until.toISOString()}::timestamptz`,
        ));
}

/** ids: los que ha visto. withRequests: también todas las solicitudes */
export async function markRead(userId: string, ids: string[], withRequests: boolean): Promise<void> {
    const seen = ids.length > 0 ? inArray(notification.id, ids) : sql`false`;
    await db
        .update(notification)
        .set({ read: true, readAt: new Date() })
        .where(and(
            eq(notification.userId, userId),
            eq(notification.read, false),
            withRequests ? sql`(${seen} or ${eq(notification.type, 'solicitud')})` : seen,
        ));
}
