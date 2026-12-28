// Los totales de los listados del panel: lo que se ve con los filtros puestos, no todo lo que hay
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { db } from '@/db';
import { inboxMessage, report, review } from '@/db/schema';
import { DEFAULT_SORT } from '@/app/lib/adminLists';
import { listContent } from '@/lib/admin/content';
import { countUnreadInbox, getInboxMessage, listInbox, type InboxFilters } from '@/lib/admin/inbox';
import { listReports } from '@/lib/admin/reports';
import { listUsers } from '@/lib/admin/users';
import { createAlbum, createUser } from './helpers';

const paging = { sort: DEFAULT_SORT, page: 1 };

describe('Bandeja', () => {
    it('sin filtro cuenta solo los abiertos, y con uno, los de ese filtro', async () => {
        const before = await countUnreadInbox();
        // Una marca en el texto: otros tests también dejan mensajes
        const mark = randomUUID();
        const base = { email: 'alguien@tests.invalid', message: `Hola ${mark}` };
        await db.insert(inboxMessage).values([
            { ...base, type: 'contacto', category: 'otro', status: 'recibido' },
            { ...base, type: 'contacto', category: 'otro', status: 'en_curso', read: true },
            { ...base, type: 'contacto', category: 'otro', status: 'resuelto', read: true },
            { ...base, type: 'contacto', category: 'otro', status: 'descartado' },
            { ...base, type: 'sugerencia', category: 'otro', status: 'en_estudio' },
            { ...base, type: 'sugerencia', category: 'otro', status: 'implementado', read: true },
            { ...base, type: 'sugerencia', category: 'otro', status: 'descartado', read: true },
        ]);
        const totals = async (filters: Partial<InboxFilters> = {}) => {
            const { count, marked } = await listInbox({ q: mark, type: null, estado: '', categoria: '', fecha: '', ...paging, ...filters });
            return [count, marked];
        };
        expect(await totals()).toEqual([3, 2]);
        expect(await totals({ type: 'contacto' })).toEqual([2, 1]);
        expect(await totals({ estado: 'terminados' })).toEqual([2, 0]);
        expect(await totals({ estado: 'descartado' })).toEqual([2, 1]);
        expect(await totals({ estado: 'descartado', type: 'sugerencia' })).toEqual([1, 0]);
        expect(await totals({ estado: 'no_leidos' })).toEqual([3, 3]);
        expect(await totals({ estado: 'todos' })).toEqual([7, 3]);
        expect(await totals({ q: randomUUID() })).toEqual([0, 0]);
        // Los números rojos: sin el descartado que nadie abrió
        const after = await countUnreadInbox();
        expect([after.contacto - before.contacto, after.sugerencia - before.sugerencia]).toEqual([1, 1]);
    });

    it('el siguiente sin leer es uno abierto', async () => {
        // En el futuro, para que sean los últimos aunque haya mensajes de otros tests
        const at = (minutes: number) => new Date(Date.now() + minutes * 60_000);
        const base = { type: 'contacto' as const, category: 'otro', email: 'a@tests.invalid', message: 'Hola' };
        const [open, , current] = await db.insert(inboxMessage).values([
            { ...base, createdAt: at(60) },
            { ...base, createdAt: at(61), status: 'descartado' },
            { ...base, createdAt: at(62), read: true },
        ]).returning({ id: inboxMessage.id });
        expect((await getInboxMessage(current.id, 'nadie'))?.nextUnreadId).toBe(open.id);
    });

    it('cuenta todas las páginas, no solo la que se ve', async () => {
        const mark = randomUUID();
        await db.insert(inboxMessage).values(Array.from({ length: 23 }, () => ({ type: 'contacto' as const, category: 'otro', email: 'a@tests.invalid', message: mark })));
        const list = await listInbox({ q: mark, type: null, estado: '', categoria: '', fecha: '', sort: DEFAULT_SORT, page: 2 });
        expect([list.rows.length, list.count, list.marked]).toEqual([3, 23, 23]);
    });
});

describe('Denuncias, Contenido y Usuarios', () => {
    it('cuentan con los filtros puestos', async () => {
        const [author, reporter] = [await createUser(), await createUser()];
        const add = async (status: 'publicada' | 'oculta') => {
            const [row] = await db.insert(review).values({ authorId: author.id, albumId: await createAlbum(), score: 7, title: 'Título', text: 'Un texto', status }).returning();
            return row.id;
        };
        const [first, second] = [await add('publicada'), await add('oculta')];
        const reported = { targetType: 'rvw' as const, reason: 'spam' as const, reporterId: reporter.id, reportedUserId: author.id };
        await db.insert(report).values([
            { ...reported, reviewId: first, status: 'en_revision' },
            { ...reported, reviewId: second, status: 'aplicada', seenAt: new Date(), resolvedAt: new Date() },
        ]);

        const reports = { q: author.username, estado: '', motivo: '', sancion: '', tipo: '', fecha: '', content: '', ...paging };
        expect(await listReports(reports)).toMatchObject({ count: 2, marked: 1 });
        expect(await listReports({ ...reports, estado: 'aplicada' })).toMatchObject({ count: 1, marked: 0 });

        const content = { q: author.username, estado: '', denuncias: '', tipo: '', fecha: '', review: '', ...paging };
        expect(await listContent(content)).toMatchObject({ count: 2, marked: 1 });
        expect(await listContent({ ...content, estado: 'oculta' })).toMatchObject({ count: 1, marked: 0 });

        const users = { q: author.username, estado: '', rol: '', sancion: '', ...paging };
        expect(await listUsers(users)).toMatchObject({ count: 1, marked: 0 });
        expect(await listUsers({ ...users, rol: 'admin' })).toMatchObject({ count: 0 });
        await db.delete(review).where(eq(review.authorId, author.id));
    });
});
