// Leer usuarios para el panel de admin. Quien llama comprueba que es admin. Solo para el servidor.
import 'server-only';
import { sql } from 'drizzle-orm';
import { db } from '@/db';
import type { AdminPage, Sort } from '@/app/lib/adminLists';
import type { AdminPerson, ModerationEntry, UserSanction } from '@/app/lib/adminModeration';
import {
    allOf, dayOf, direction, getHistory, getSanctions, matchesPerson, matchesText, personColumns, readRows, sanctionCount, toPerson, userStatus,
    type PersonRow,
} from './shared';

export interface AdminUserRow extends AdminPerson {
    reportsReceived: number;
    /** AAAA-MM-DD */
    createdAt: string;
}

export interface AdminUserDetail extends AdminUserRow {
    email: string;
    lastLogin: string | null;
    rvws: number;
    reportsMade: number;
    sanctionList: UserSanction[];
    history: ModerationEntry[];
}

const reportsReceived = sql`(select count(*)::int from report rep where rep.reported_user_id = u.id)`;
const columns = sql`${personColumns}, ${reportsReceived} as reports_received, ${dayOf(sql`u.created_at`)} as created`;
type UserRow = PersonRow & { reports_received: number; created: string };

const toRow = (row: UserRow): AdminUserRow => ({ ...toPerson(row)!, reportsReceived: row.reports_received, createdAt: row.created });

export const USER_SORTS = ['date', 'reports', 'sanctions'] as const;
const SORT_COLUMN: Record<string, ReturnType<typeof sql>> = { date: sql`u.created_at`, reports: reportsReceived, sanctions: sanctionCount };

export interface UserFilters { q: string; estado: string; rol: string; sancion: string; sort: Sort; page: number }

export const listUsers = ({ q, estado, rol, sancion, sort, page }: UserFilters): Promise<AdminPage<AdminUserRow>> =>
    readRows<UserRow, AdminUserRow>({
        select: columns,
        from: sql`"user" u`,
        where: allOf([
            q ? sql`(${matchesPerson(q)} or ${matchesText(sql`u.email`, q)})` : null,
            estado ? sql`${userStatus} = ${estado}` : null,
            rol ? sql`u.role::text = ${rol}` : null,
            sancion ? sql`least(${sanctionCount}, 3) = ${Number(sancion)}::int` : null,
        ]),
        orderBy: sql`${SORT_COLUMN[sort.key]} ${direction(sort.dir)}, u.created_at desc, u.id`,
        page,
    }, toRow);

export async function countUsers(): Promise<number> {
    const { rows } = await db.execute<{ count: number }>(sql`select count(*)::int as count from "user"`);
    return rows[0].count;
}

export async function getAdminUser(id: string, adminId: string): Promise<AdminUserDetail | null> {
    const { rows } = await db.execute<UserRow & { email: string; last_login: string | null; rvws: number; reports_made: number }>(sql`
        select ${columns}, u.email, ${dayOf(sql`u.last_login_at`)} as last_login,
            (select count(*)::int from review r where r.author_id = u.id and r.status = 'publicada') as rvws,
            (select count(*)::int from report rep where rep.reporter_id = u.id) as reports_made
        from "user" u where u.id = ${id}`);
    const [row] = rows;
    if (!row) return null;
    const [sanctionList, history] = await Promise.all([getSanctions(id), getHistory(sql`l.user_id = ${id}`, adminId)]);
    return {
        ...toRow(row), email: row.email, lastLogin: row.last_login, rvws: row.rvws, reportsMade: row.reports_made, sanctionList, history,
    };
}
