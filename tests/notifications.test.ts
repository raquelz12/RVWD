// Los avisos vistos: qué se marca en el servidor y qué enseña la campana
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { markAllNotificationsRead, markNotificationsRead } from '@/app/actions/notifications';
import { GET } from '@/app/api/notifications/route';
import type { NotificationsResponse } from '@/app/lib/notifications';
import { db } from '@/db';
import { notification } from '@/db/schema';
import { as, createUser, type TestUser } from './helpers';

const bell = async (): Promise<NotificationsResponse> => (await GET()).json();

async function send(to: TestUser, count: number) {
    await db.insert(notification).values(Array.from({ length: count }, () => ({ id: randomUUID(), userId: to.id, type: 'legal' as const, message: 'Hola', link: '/legal', eventKey: randomUUID() })));
}

describe('marcar como leídos', () => {
    it('al abrir la campana, todos, también los que no caben; los que llegan después y los de otra persona, no', async () => {
        const [who, other] = await Promise.all([createUser(), createUser()]);
        await Promise.all([send(who, 9), send(other, 1)]);
        as(who);
        const before = await bell();
        expect(before.items).toHaveLength(6);
        expect(before.unread).toBe(9);
        await send(who, 1);
        expect(await markAllNotificationsRead(before.items[0].date)).toBe(1);
        expect(await db.$count(notification, eq(notification.userId, who.id))).toBe(10);
        as(other);
        expect((await bell()).unread).toBe(1);
    });

    it('en la página, solo los que se ven', async () => {
        const who = await createUser();
        await send(who, 3);
        as(who);
        expect(await markNotificationsRead([(await bell()).items[0].id])).toBe(2);
    });

    it('con una fecha que no vale no marca nada', async () => {
        const who = await createUser();
        await send(who, 1);
        as(who);
        expect(await markAllNotificationsRead('mañana')).toBe(1);
    });
});

describe('la campana', () => {
    const items = Array.from({ length: 2 }, (_, i) => ({ id: `n${i}`, date: '2026-12-28T10:00:00.000Z', read: false }));
    let isRead = false;
    let answers: (() => void)[] = [];

    beforeEach(() => {
        vi.resetModules();
        isRead = false;
        answers = [];
        // Cada respuesta lleva lo que había al pedirla y llega cuando se le dice
        vi.stubGlobal('fetch', vi.fn(() => {
            const body = { items: items.map((item) => ({ ...item, read: isRead })), unread: isRead ? 0 : 9 };
            return new Promise((resolve) => answers.push(() => resolve(Response.json(body))));
        }));
        vi.doMock('@/app/actions/notifications', () => ({ markAllNotificationsRead: async () => { isRead = true; return 0; } }));
    });
    afterEach(() => {
        vi.unstubAllGlobals();
        vi.doUnmock('@/app/actions/notifications');
    });
    const answer = async (i: number) => {
        await vi.waitFor(() => expect(answers.length).toBeGreaterThan(i));
        answers[i]();
        await new Promise((resolve) => setTimeout(resolve, 20));
    };

    it('una respuesta que llega tarde no devuelve el número, y el punto se quita al cerrar', async () => {
        const { openNotifications, closeNotifications, getNotificationsState } = await import('@/lib/useNotifications');
        openNotifications();
        openNotifications();
        await answer(1);
        expect(getNotificationsState().unread).toBe(0);
        // La primera, con lo de antes de marcarlos: se vuelve a preguntar
        await answer(0);
        expect(getNotificationsState().unread).toBe(0);
        await answer(2);
        expect(getNotificationsState().unread).toBe(0);
        // Abierta, se sigue viendo cuáles son nuevos
        expect(getNotificationsState().items?.map((item) => item.read)).toEqual([false, false]);
        closeNotifications();
        expect(getNotificationsState().items?.map((item) => item.read)).toEqual([true, true]);
    });
});
