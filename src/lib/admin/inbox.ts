// Leer la Bandeja para el panel de admin. Quien llama comprueba que es admin. Solo para el servidor.
import 'server-only';
import { sql, type SQL } from 'drizzle-orm';
import { db } from '@/db';
import type { AdminPage, Sort } from '@/app/lib/adminLists';
import type { AdminPerson } from '@/app/lib/adminModeration';
import type { InboxStatus, InboxType } from '@/app/lib/inbox';
import {
    allOf, dateFilter, dayOf, daysUntil, direction, matchesPerson, matchesText, personColumns, readRows, toPerson, type PersonRow,
} from './shared';

export interface InboxRow {
    id: string;
    type: InboxType;
    /** Las sugerencias no lo piden */
    name: string | null;
    email: string;
    /** Si escribió con la sesión iniciada y sigue teniendo cuenta */
    user: AdminPerson | null;
    category: string;
    message: string;
    status: InboxStatus;
    read: boolean;
    /** AAAA-MM-DD */
    createdAt: string;
}

export interface InboxEntry {
    id: string;
    kind: 'respuesta' | 'nota' | 'evento';
    /** "Tú", "@usuario" o "Admin" si ya no tiene cuenta */
    admin: string;
    daysAgo: number;
    text: string;
}

export interface InboxDetail extends InboxRow {
    /** Respuestas, de la primera a la última */
    replies: InboxEntry[];
    /** Notas y cambios, lo último primero */
    activity: InboxEntry[];
    nextUnreadId: string | null;
}

const columns = sql`m.id, m.type, m.name, m.email, m.category, m.message, m.status, m.read, ${dayOf(sql`m.created_at`)} as created, ${personColumns}`;
const from = sql`inbox_message m left join "user" u on u.id = m.user_id`;
type MessageRow = PersonRow & {
    id: string; type: InboxType; name: string | null; email: string; category: string; message: string; status: InboxStatus; read: boolean; created: string;
};

const toRow = (row: MessageRow): InboxRow => ({
    id: row.id, type: row.type, name: row.name, email: row.email, category: row.category, message: row.message, status: row.status, read: row.read,
    createdAt: row.created, user: toPerson(row),
});

const isOpenStatus = (status: SQL) => sql`${status} not in ('resuelto', 'implementado', 'descartado')`;
const isOpen = isOpenStatus(sql`m.status`);

export interface InboxFilters {
    q: string;
    /** null: los dos */
    type: InboxType | null;
    /** Vacío: los abiertos */
    estado: string;
    categoria: string;
    fecha: string;
    sort: Sort;
    page: number;
}

function matchesStatus(filter: string) {
    if (!filter) return isOpen;
    if (filter === 'todos') return null;
    if (filter === 'no_leidos') return sql`not m.read`;
    if (filter === 'terminados') return sql`m.status in ('resuelto', 'implementado')`;
    return sql`m.status::text = ${filter}`;
}

export const listInbox = ({ q, type, estado, categoria, fecha, sort, page }: InboxFilters): Promise<AdminPage<InboxRow>> =>
    readRows<MessageRow, InboxRow>({
        select: columns,
        from,
        where: allOf([
            type ? sql`m.type::text = ${type}` : null,
            // coalesce: sin cuenta, comparar con su usuario daría null
            q ? sql`(${matchesText(sql`concat_ws(' ', m.name, m.email, m.message)`, q)} or coalesce(${matchesPerson(q)}, false))` : null,
            matchesStatus(estado),
            categoria ? sql`m.category = ${categoria}` : null,
            dateFilter(sql`m.created_at`, fecha),
        ]),
        marked: sql`not m.read`,
        orderBy: sql`m.created_at ${direction(sort.dir)}, m.id`,
        page,
    }, toRow);

/** Los abiertos sin leer: lo que queda pendiente, con cualquier filtro */
export async function countUnreadInbox(): Promise<Record<InboxType, number>> {
    const { rows } = await db.execute<Record<InboxType, number>>(sql`
        select (count(*) filter (where m.type = 'contacto'))::int as contacto, (count(*) filter (where m.type = 'sugerencia'))::int as sugerencia
        from inbox_message m where not m.read and ${isOpen}`);
    return rows[0];
}

/** Las últimas sin terminar, para el dashboard */
export async function getOpenSuggestions(limit: number): Promise<InboxRow[]> {
    const { rows } = await db.execute<MessageRow>(sql`
        select ${columns} from ${from} where m.type = 'sugerencia' and ${isOpen} order by m.created_at desc, m.id limit ${limit}`);
    return rows.map(toRow);
}

export async function getInboxMessage(id: string, adminId: string): Promise<InboxDetail | null> {
    const [found, entries] = await Promise.all([
        db.execute<MessageRow & { next_id: string | null }>(sql`
            select ${columns},
                -- El siguiente abierto sin leer más antiguo y, si no quedan, vuelta a empezar
                (select o.id from inbox_message o where not o.read and ${isOpenStatus(sql`o.status`)} and o.id <> m.id
                    order by (o.created_at, o.id) < (m.created_at, m.id) desc, o.created_at desc, o.id desc limit 1) as next_id
            from ${from} where m.id = ${id}`),
        db.execute<{ id: string; kind: InboxEntry['kind']; admin_id: string | null; username: string | null; text: string; day: string }>(sql`
            select a.id, a.kind, a.admin_id, u.username, a.text, ${dayOf(sql`a.created_at`)} as day
            from inbox_activity a left join "user" u on u.id = a.admin_id
            where a.message_id = ${id} order by a.created_at desc, a.id`),
    ]);
    const [row] = found.rows;
    if (!row) return null;
    const all = entries.rows.map((entry): InboxEntry => ({
        id: entry.id,
        kind: entry.kind,
        admin: entry.admin_id === adminId ? 'Tú' : entry.username ? `@${entry.username}` : 'Admin',
        daysAgo: -daysUntil(entry.day),
        text: entry.text,
    }));
    return {
        ...toRow(row),
        replies: all.filter((entry) => entry.kind === 'respuesta').reverse(),
        activity: all.filter((entry) => entry.kind !== 'respuesta'),
        nextUnreadId: row.next_id,
    };
}
