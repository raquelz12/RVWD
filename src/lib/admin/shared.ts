// Trozos de consulta que comparten las páginas de admin. Solo para el servidor.
import 'server-only';
import { sql, type SQL } from 'drizzle-orm';
import { db } from '@/db';
import type { AdminPage, SortDir } from '@/app/lib/adminLists';
import {
    SANCTION_TYPE_LABEL, sanctionReasonLabel,
    type AdminPerson, type ModerationEntry, type SanctionType, type UserRole, type UserSanction, type UserStatus,
} from '@/app/lib/adminModeration';
import { fold } from '@/utils/fold';
import { toDay } from '../dates';
import { foldedText } from '../foldedText';

const PER_PAGE = 20;
const DAY_MS = 24 * 60 * 60 * 1000;

/** AAAA-MM-DD, el día que era en España */
export const dayOf = (column: SQL) => sql`to_char(${column} at time zone 'Europe/Madrid', 'YYYY-MM-DD')`;

/** Días de calendario desde hoy: negativo si ya ha pasado */
export const daysUntil = (day: string) => Math.round((Date.parse(day) - Date.parse(toDay(new Date()))) / DAY_MS);

export const direction = (dir: SortDir) => (dir === 'asc' ? sql`asc` : sql`desc`);

/** and de las condiciones que haya */
export const allOf = (conditions: (SQL | null)[]): SQL => {
    const present = conditions.filter((condition) => condition !== null);
    return present.length > 0 ? sql.join(present, sql` and `) : sql`true`;
};

/** Filtro de fecha: hoy (en España), últimos 7 días o último mes */
export function dateFilter(column: SQL, filter: string): SQL | null {
    if (filter === 'today') return sql`${dayOf(column)} = ${dayOf(sql`now()`)}`;
    if (filter === 'week') return sql`${column} > now() - interval '7 days'`;
    if (filter === 'month') return sql`${column} > now() - interval '30 days'`;
    return null;
}

// ---------- Personas: para consultas con la tabla user con alias u ----------

export const userStatus = sql`case
    when u.banned and (u.ban_expires is null or u.ban_expires > now()) then 'baneado'
    when u.deactivated_at is not null then 'cerrado'
    when u.suspended_until > now() then 'suspendido'
    else 'activo' end`;

export const sanctionCount = sql`(select count(*)::int from sanction s where s.user_id = u.id and s.expires_at > now())`;

const fullName = sql`concat_ws(' ', u.name, u.last_name)`;

export const personColumns = sql`u.id as p_id, ${fullName} as p_name, u.username as p_username, u.image as p_image, u.role as p_role,
    ${userStatus} as p_status, ${dayOf(sql`u.suspended_until`)} as p_suspended, ${sanctionCount} as p_sanctions`;

export type PersonRow = Record<string, unknown> & {
    p_id: string | null; p_name: string; p_username: string; p_image: string | null; p_role: UserRole;
    p_status: UserStatus; p_suspended: string | null; p_sanctions: number;
};

/** null si ya no tiene cuenta */
export const toPerson = (row: PersonRow): AdminPerson | null => (row.p_id === null ? null : {
    id: row.p_id,
    name: row.p_name,
    username: `@${row.p_username}`,
    avatar: row.p_image ?? '/default-avatar.svg',
    status: row.p_status,
    role: row.p_role,
    suspendedUntil: row.p_status === 'suspendido' ? row.p_suspended : null,
    sanctions: row.p_sanctions,
});

const clean = (query: string) => fold(query.replace(/^@/, ''));

/** Por nombre o @usuario (con o sin la @) */
export const matchesPerson = (query: string): SQL =>
    sql`(strpos(u.username, ${clean(query)}) > 0 or strpos(${foldedText(fullName)}, ${clean(query)}) > 0)`;

export const matchesText = (column: SQL, query: string): SQL => sql`strpos(${foldedText(column)}, ${fold(query)}) > 0`;

// ---------- Páginas ----------

/** Si se pide una página que ya no existe, la última. marked: cuáles se cuentan aparte */
export async function readRows<Row extends Record<string, unknown>, Item>(
    { select, from, where, marked = sql`false`, orderBy, page }: { select: SQL; from: SQL; where: SQL; marked?: SQL; orderBy: SQL; page: number },
    toItem: (row: Row) => Item,
): Promise<AdminPage<Item>> {
    const counted = await db.execute<{ count: number; marked: number }>(sql`
        select count(*)::int as count, (count(*) filter (where ${marked}))::int as marked from ${from} where ${where}`);
    const { count, marked: markedCount } = counted.rows[0];
    const totalPages = Math.max(1, Math.ceil(count / PER_PAGE));
    const shown = Math.min(page, totalPages);
    const { rows } = await db.execute<Row>(sql`
        select ${select} from ${from} where ${where} order by ${orderBy} limit ${PER_PAGE} offset ${(shown - 1) * PER_PAGE}`);
    return { rows: rows.map(toItem), count, marked: markedCount, page: shown, totalPages };
}

// ---------- Sanciones e historial ----------

/** Las activas, de la más reciente a la más antigua */
export async function getSanctions(userId: string): Promise<UserSanction[]> {
    const { rows } = await db.execute<{ id: string; type: SanctionType; reason: string; note: string; content_id: string | null; day: string; expires: string }>(sql`
        select id, type, reason, internal_note as note, coalesce(review_id, comment_id) as content_id,
            ${dayOf(sql`created_at`)} as day, ${dayOf(sql`expires_at`)} as expires
        from sanction where user_id = ${userId} and expires_at > now()
        order by created_at desc, id`);
    return rows.map((row) => ({
        id: row.id,
        daysAgo: -daysUntil(row.day),
        expiresIn: daysUntil(row.expires),
        reason: sanctionReasonLabel(row.reason),
        type: SANCTION_TYPE_LABEL[row.type],
        internalNote: row.note,
        contentId: row.content_id,
    }));
}

/** Lo que han hecho los admins sobre algo, lo último primero. where: sobre moderation_log con alias l */
export async function getHistory(where: SQL, adminId: string): Promise<ModerationEntry[]> {
    const { rows } = await db.execute<{ id: string; admin_id: string | null; username: string | null; action: string; note: string | null; day: string }>(sql`
        select l.id, l.admin_id, u.username, l.action, l.note, ${dayOf(sql`l.created_at`)} as day
        from moderation_log l left join "user" u on u.id = l.admin_id
        where ${where} order by l.created_at desc, l.id limit 100`);
    return rows.map((row) => ({
        id: row.id,
        daysAgo: -daysUntil(row.day),
        admin: row.admin_id === adminId ? 'Tú' : row.username ? `@${row.username}` : row.action.startsWith('Automático') ? 'RVWD' : 'Admin',
        action: row.action,
        note: row.note,
    }));
}
