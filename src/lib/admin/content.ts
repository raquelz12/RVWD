// Leer RVWs y comentarios para el panel de admin, también los ocultos y eliminados. Quien llama comprueba que es admin.
// Solo para el servidor.
import 'server-only';
import { sql } from 'drizzle-orm';
import { db } from '@/db';
import type { AdminPage, Sort } from '@/app/lib/adminLists';
import type { AdminPerson, ContentStatus, ContentType, ModerationEntry, ReportStatus } from '@/app/lib/adminModeration';
import { commentHref } from '@/app/lib/commentRules';
import type { ReportReason } from '@/app/lib/reports';
import { DELETED_USER, MEDIA_LABEL, mediaHref } from '@/app/lib/reviewCard';
import type { MediaType } from '@/types/music';
import { artistPicture, toArtistPictureUrl } from '../catalog/artistPicture';
import { toCoverUrl } from '../catalog/coverUrl';
import {
    allOf, dateFilter, dayOf, direction, getHistory, matchesPerson, matchesText, personColumns, readRows, toPerson,
    type PersonRow,
} from './shared';

const EXCERPT_LENGTH = 120;
const REPORTS_SHOWN = 5;

export interface AdminContentRow {
    id: string;
    type: ContentType;
    /** Lo reseñado; en un comentario, lo de la RVW donde está */
    subject: string;
    excerpt: string;
    status: ContentStatus;
    /** La eliminó quien la escribió: no se puede restaurar */
    deletedByAuthor: boolean;
    favs: number;
    reports: number;
    pendingReports: number;
    /** AAAA-MM-DD */
    createdAt: string;
    /** null si ya no tiene cuenta */
    author: AdminPerson | null;
    /** Dónde se ve en la web; null si no está publicado */
    publicHref: string | null;
}

export interface ContentReport {
    id: string;
    reporter: string;
    reason: ReportReason;
    status: ReportStatus;
    createdAt: string;
}

export interface AdminContentDetail extends AdminContentRow {
    title: string | null;
    text: string;
    score: number | null;
    edited: boolean;
    subjectKind: string;
    subjectArtist: string;
    subjectHref: string;
    subjectImage: string;
    /** Solo en las RVWs */
    commentsCount: number;
    /** Solo en los comentarios: la RVW donde está y, si es una respuesta, a quién */
    review: { id: string; author: string; excerpt: string } | null;
    replyTo: { author: string; text: string } | null;
    /** Las primeras: pendientes delante y, después, las más recientes */
    reportList: ContentReport[];
    history: ModerationEntry[];
    nextPendingId: string | null;
}

// RVWs y comentarios juntos. Los que se vaciaron al borrar una cuenta o al pasar los 90 días ya no enseñan nada
const from = sql`(
    select 'rvw' as type, r.id, r.author_id, r.title, r.text, r.score::float as score, r.status, r.deleted_by_author, r.created_at, r.edited_at,
        r.artist_id, r.album_id, r.song_id, null::text as review_id, null::text as parent_id,
        (select count(*)::int from fav_review f where f.review_id = r.id) as favs,
        (select count(*)::int from report rep where rep.review_id = r.id) as reports,
        (select count(*)::int from report rep where rep.review_id = r.id and rep.status = 'en_revision') as pending
    from review r
    union all
    select 'comentario', c.id, c.author_id, null, c.text, null, c.status, c.deleted_by_author, c.created_at, c.edited_at,
        r.artist_id, r.album_id, r.song_id, c.review_id, c.parent_id,
        (select count(*)::int from fav_comment f where f.comment_id = c.id),
        (select count(*)::int from report rep where rep.comment_id = c.id),
        (select count(*)::int from report rep where rep.comment_id = c.id and rep.status = 'en_revision')
    from comment c inner join review r on r.id = c.review_id
    where c.text <> ''
) item
left join "user" u on u.id = item.author_id
left join album on album.id = item.album_id
left join song on song.id = item.song_id
left join artist on artist.id = coalesce(item.artist_id, album.artist_id, song.artist_id)`;

const subject = sql`coalesce(album.name, song.name, artist.name)`;
const columns = sql`item.type, item.id, item.title, item.text, item.score, item.status, item.deleted_by_author, item.favs, item.reports, item.pending,
    item.review_id, item.parent_id, ${dayOf(sql`item.created_at`)} as created, ${subject} as subject, ${personColumns}`;

type ItemRow = PersonRow & {
    type: ContentType; id: string; title: string | null; text: string; score: number | null; status: ContentStatus; deleted_by_author: boolean;
    favs: number; reports: number; pending: number; review_id: string | null; parent_id: string | null; created: string; subject: string;
};

const excerptOf = (text: string, length = EXCERPT_LENGTH) => (text.length > length ? `${text.slice(0, length).trimEnd()}…` : text);

const toRow = (row: ItemRow): AdminContentRow => ({
    id: row.id,
    type: row.type,
    subject: row.subject,
    excerpt: excerptOf(row.title ? `${row.title}. ${row.text}` : row.text),
    status: row.status,
    deletedByAuthor: row.deleted_by_author,
    favs: row.favs,
    reports: row.reports,
    pendingReports: row.pending,
    createdAt: row.created,
    author: toPerson(row),
    publicHref: row.status !== 'publicada' ? null : row.review_id === null ? `/reviews/${row.id}` : commentHref(row.review_id, row.id),
});

export const CONTENT_SORTS = ['date', 'likes', 'reports'] as const;
const SORT_COLUMN: Record<string, ReturnType<typeof sql>> = { date: sql`item.created_at`, likes: sql`item.favs`, reports: sql`item.reports` };

export interface ContentFilters {
    q: string; estado: string; denuncias: string; tipo: string; fecha: string;
    /** Solo los comentarios de esa RVW */
    review: string;
    sort: Sort; page: number;
}

const REPORTS_FILTER: Record<string, ReturnType<typeof sql>> = {
    ninguna: sql`item.reports = 0`, alguna: sql`item.reports > 0`, pendientes: sql`item.pending > 0`,
};

export const listContent = ({ q, estado, denuncias, tipo, fecha, review, sort, page }: ContentFilters): Promise<AdminPage<AdminContentRow>> =>
    readRows<ItemRow, AdminContentRow>({
        select: columns,
        from,
        where: allOf([
            q ? sql`(${matchesPerson(q)} or ${matchesText(sql`concat_ws(' ', item.title, item.text)`, q)} or ${matchesText(subject, q)})` : null,
            estado ? sql`item.status::text = ${estado}` : null,
            denuncias ? REPORTS_FILTER[denuncias] : null,
            tipo ? sql`item.type = ${tipo}` : null,
            review ? sql`item.review_id = ${review}` : null,
            dateFilter(sql`item.created_at`, fecha),
        ]),
        orderBy: sql`${SORT_COLUMN[sort.key]} ${direction(sort.dir)}, item.created_at desc, item.id`,
        page,
    }, toRow);

export async function countContent(): Promise<{ total: number; withPending: number }> {
    const { rows } = await db.execute<{ total: number; with_pending: number }>(sql`
        select (select count(*) from review)::int + (select count(*) from comment where text <> '')::int as total,
            (select count(distinct coalesce(review_id, comment_id))::int from report where status = 'en_revision') as with_pending`);
    return { total: rows[0].total, withPending: rows[0].with_pending };
}

export async function getAdminContent(id: string, adminId: string): Promise<AdminContentDetail | null> {
    const { rows } = await db.execute<ItemRow & {
        edited: boolean; artist_id: string; album_id: string | null; song_id: string | null; artist_name: string; picture: string | null; cover: string | null;
        comments: number; review_author: string | null; review_title: string | null; review_text: string | null;
        parent_author: string | null; parent_text: string | null; next_id: string | null;
    }>(sql`
        with pending as (
            select coalesce(review_id, comment_id) as id, max(created_at) as last from report
            where status = 'en_revision' and coalesce(review_id, comment_id) is not null group by 1
        )
        select ${columns}, item.edited_at is not null as edited, artist.id as artist_id, item.album_id, item.song_id, artist.name as artist_name,
            ${artistPicture} as picture, coalesce(album.cover_url, song_album.cover_url) as cover,
            (select count(*)::int from comment c where c.review_id = item.id and c.text <> '') as comments,
            review_user.username as review_author, reviewed.title as review_title, reviewed.text as review_text,
            parent_user.username as parent_author, parent.text as parent_text,
            -- El siguiente con pendientes y, si no quedan, vuelta a empezar
            (select p.id from pending p where p.id <> item.id
                order by (p.last, p.id) < (coalesce((select last from pending where id = item.id), now()), item.id) desc, p.last desc, p.id desc
                limit 1) as next_id
        from ${from}
        left join album song_album on song_album.id = song.album_id
        left join review reviewed on reviewed.id = item.review_id
        left join "user" review_user on review_user.id = reviewed.author_id
        left join comment parent on parent.id = item.parent_id
        left join "user" parent_user on parent_user.id = parent.author_id
        where item.id = ${id}`);
    const [row] = rows;
    if (!row) return null;

    const [reports, history] = await Promise.all([
        db.execute<{ id: string; username: string | null; reason: ReportReason; status: ReportStatus; created: string }>(sql`
            select rep.id, u.username, rep.reason, rep.status, ${dayOf(sql`rep.created_at`)} as created
            from report rep left join "user" u on u.id = rep.reporter_id
            where rep.review_id = ${id} or rep.comment_id = ${id}
            order by rep.status = 'en_revision' desc, rep.created_at desc, rep.id limit ${REPORTS_SHOWN}`),
        getHistory(sql`(l.review_id = ${id} or l.comment_id = ${id})`, adminId),
    ]);
    const kind: MediaType = row.album_id !== null ? 'album' : row.song_id !== null ? 'cancion' : 'artista';
    const nameOf = (username: string | null) => (username ? `@${username}` : DELETED_USER);
    return {
        ...toRow(row),
        title: row.title,
        text: row.text,
        score: row.score,
        edited: row.edited,
        subjectKind: MEDIA_LABEL[kind],
        subjectArtist: kind === 'artista' ? '' : row.artist_name,
        subjectHref: mediaHref(kind, row.album_id ?? row.song_id ?? row.artist_id),
        subjectImage: kind === 'artista' ? toArtistPictureUrl(row.picture) : toCoverUrl(row.cover),
        commentsCount: row.comments,
        review: row.review_id !== null
            ? { id: row.review_id, author: nameOf(row.review_author), excerpt: excerptOf(`${row.review_title}. ${row.review_text}`) }
            : null,
        replyTo: row.parent_id !== null ? { author: nameOf(row.parent_author), text: excerptOf(row.parent_text || 'Comentario eliminado') } : null,
        reportList: reports.rows.map((r) => ({
            id: r.id, reporter: nameOf(r.username), reason: r.reason, status: r.status, createdAt: r.created,
        })),
        history,
        nextPendingId: row.next_id,
    };
}
