// Leer denuncias para el panel de admin. Quien llama comprueba que es admin. Solo para el servidor.
import 'server-only';
import { sql } from 'drizzle-orm';
import { db } from '@/db';
import type { AdminPage, Sort } from '@/app/lib/adminLists';
import type { AdminPerson, ModerationEntry, ReportStatus, UserSanction } from '@/app/lib/adminModeration';
import type { ReportReason, ReportTargetType } from '@/app/lib/reports';
import {
    allOf, dateFilter, dayOf, direction, getHistory, getSanctions, matchesPerson, personColumns, readRows, sanctionCount, toPerson,
    type PersonRow,
} from './shared';

export interface AdminReportRow {
    id: string;
    type: ReportTargetType;
    reason: ReportReason;
    status: ReportStatus;
    /** AAAA-MM-DD */
    createdAt: string;
    /** Ningún admin la ha abierto todavía */
    isNew: boolean;
    /** A quién se denuncia; null si ya no tiene cuenta */
    user: AdminPerson | null;
    /** La ficha de lo denunciado; null si ya no existe */
    contentHref: string | null;
}

export interface AdminReportDetail extends AdminReportRow {
    details: string | null;
    /** Cómo era al denunciarlo */
    snapshot: string | null;
    /** Ha cambiado desde entonces */
    changed: boolean;
    reporter: { id: string; username: string } | null;
    /** La ha puesto la web, por una palabra prohibida */
    automatic: boolean;
    reportsReceived: number;
    sanctionList: UserSanction[];
    history: ModerationEntry[];
    nextId: string | null;
}

const columns = sql`rep.id, rep.target_type as type, rep.reason, rep.status, ${dayOf(sql`rep.created_at`)} as created,
    rep.seen_at is null as is_new, coalesce(rep.review_id, rep.comment_id) as content_id, ${personColumns}`;
const from = sql`report rep left join "user" u on u.id = rep.reported_user_id`;
type ReportRow = PersonRow & {
    id: string; type: ReportTargetType; reason: ReportReason; status: ReportStatus; created: string; is_new: boolean; content_id: string | null;
};

function toRow(row: ReportRow): AdminReportRow {
    const user = toPerson(row);
    return {
        id: row.id, type: row.type, reason: row.reason, status: row.status, createdAt: row.created, isNew: row.is_new, user,
        contentHref: row.type === 'perfil'
            ? user && `/admin/users/${user.id}`
            : row.content_id && `/admin/content/${encodeURIComponent(row.content_id)}`,
    };
}

export const REPORT_SORTS = ['date', 'sanctions'] as const;
const SORT_COLUMN: Record<string, ReturnType<typeof sql>> = { date: sql`rep.created_at`, sanctions: sanctionCount };

export interface ReportFilters {
    q: string; estado: string; motivo: string; sancion: string; tipo: string; fecha: string;
    /** Solo las de esa RVW o ese comentario */
    content: string;
    sort: Sort; page: number;
}

export const listReports = ({ q, estado, motivo, sancion, tipo, fecha, content, sort, page }: ReportFilters): Promise<AdminPage<AdminReportRow>> =>
    readRows<ReportRow, AdminReportRow>({
        select: columns,
        from,
        where: allOf([
            q ? matchesPerson(q) : null,
            estado ? sql`rep.status::text = ${estado}` : null,
            motivo ? sql`rep.reason::text = ${motivo}` : null,
            sancion ? sql`least(${sanctionCount}, 3) = ${Number(sancion)}::int` : null,
            tipo ? sql`rep.target_type::text = ${tipo}` : null,
            content ? sql`(rep.review_id = ${content} or rep.comment_id = ${content})` : null,
            dateFilter(sql`rep.created_at`, fecha),
        ]),
        orderBy: sql`${SORT_COLUMN[sort.key]} ${direction(sort.dir)}, rep.created_at desc, rep.id`,
        page,
    }, toRow);

export async function countReports(): Promise<{ total: number; unseen: number; pending: number }> {
    const { rows } = await db.execute<{ total: number; unseen: number; pending: number }>(sql`
        select count(*)::int as total, (count(*) filter (where seen_at is null))::int as unseen,
            (count(*) filter (where status = 'en_revision'))::int as pending
        from report`);
    return rows[0];
}

/** Las últimas sin resolver, para el dashboard */
export async function getPendingReports(limit: number): Promise<AdminReportRow[]> {
    const { rows } = await db.execute<ReportRow>(sql`
        select ${columns} from ${from} where rep.status = 'en_revision' order by rep.created_at desc, rep.id limit ${limit}`);
    return rows.map(toRow);
}

/** Lo que se guarda y se compara de cada tipo: el título y el texto, el comentario, o el nombre y la bio */
export const snapshotOf = {
    rvw: sql`(select r.title || E'\n\n' || r.text from review r where r.id = rep.review_id)`,
    comentario: sql`(select c.text from comment c where c.id = rep.comment_id)`,
    perfil: sql`(select concat_ws(E'\n\n', concat_ws(' ', p.name, p.last_name), nullif(p.bio, '')) from "user" p where p.id = rep.reported_user_id)`,
};

export async function getAdminReport(id: string, adminId: string): Promise<AdminReportDetail | null> {
    const { rows } = await db.execute<ReportRow & {
        details: string | null; snapshot: string | null; current: string | null; reporter_id: string | null; reporter: string | null; automatic: boolean;
        reports_received: number; next_id: string | null;
    }>(sql`
        select ${columns}, rep.details, rep.snapshot, rep.automatic,
            case rep.target_type when 'rvw' then ${snapshotOf.rvw} when 'comentario' then ${snapshotOf.comentario} else ${snapshotOf.perfil} end as current,
            reporter.id as reporter_id, reporter.username as reporter,
            (select count(*)::int from report o where o.reported_user_id = rep.reported_user_id) as reports_received,
            -- La siguiente pendiente más antigua y, si no quedan, vuelta a empezar
            (select o.id from report o where o.status = 'en_revision' and o.id <> rep.id
                order by (o.created_at, o.id) < (rep.created_at, rep.id) desc, o.created_at desc, o.id desc limit 1) as next_id
        from ${from} left join "user" reporter on reporter.id = rep.reporter_id
        where rep.id = ${id}`);
    const [row] = rows;
    if (!row) return null;
    const base = toRow(row);
    const [sanctionList, history] = await Promise.all([
        base.user ? getSanctions(base.user.id) : [],
        getHistory(sql`l.report_id = ${id}`, adminId),
    ]);
    return {
        ...base,
        details: row.details,
        snapshot: row.snapshot,
        changed: row.snapshot !== null && row.current !== null && row.snapshot !== row.current,
        reporter: row.reporter_id !== null ? { id: row.reporter_id, username: `@${row.reporter}` } : null,
        automatic: row.automatic,
        reportsReceived: row.reports_received,
        sanctionList,
        history,
        nextId: row.next_id,
    };
}
