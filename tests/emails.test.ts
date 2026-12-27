// Los avisos por correo: solo a quien los quiere, y sin pasarse
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { addComment } from '@/app/actions/comments';
import { setFav } from '@/app/actions/favs';
import { followUser, unfollowUser } from '@/app/actions/follows';
import { publishReview } from '@/app/reviews/actions';
import { db } from '@/db';
import { notification, user } from '@/db/schema';
import { sendEmail, type Email } from '@/lib/email';
import { notify } from '@/lib/notifications';
import { canEmailNotice } from '@/lib/rateLimit';
import { as, createAlbum, createUser, type TestUser } from './helpers';
import { settle } from './stubs/next-server';

vi.mock('@/lib/email', () => ({ sendEmail: vi.fn(async () => {}), canSendEmail: true }));

const ON = { bell: true, email: true };
const OFF = { bell: true, email: false };
const ALL = { comments: ON, favs: ON, follows: ON };

/** Los que le han llegado */
async function sentTo(who: TestUser): Promise<Email[]> {
    await settle();
    return vi.mocked(sendEmail).mock.calls.map(([email]) => email).filter(({ to }) => to === who.email);
}

async function publish(who: TestUser): Promise<string> {
    as(who);
    return (await publishReview('album', await createAlbum(), { score: '7', title: 'Título', text: 'Texto' })).id!;
}

beforeEach(() => { vi.mocked(sendEmail).mockClear(); });

describe('avisos por correo', () => {
    it('cada uno dice quién, qué y dónde verlo, sin el texto del comentario', async () => {
        const [author, other] = await Promise.all([createUser({ notificationPrefs: ALL }), createUser({ notificationPrefs: ALL })]);
        const id = await publish(author);
        as(other);
        await addComment(id, 'Texto secreto', null);
        await setFav('rvw', id, true);
        await followUser(author.id);
        const emails = await sentTo(author);
        expect(emails.map((email) => email.subject).sort()).toEqual(['Alguien ha empezado a seguirte en RVWD', 'Han comentado tu RVW', 'Tu RVW tiene un fav nuevo']);
        for (const email of emails) expect(email.text).toContain(`@${other.username}`);
        const comment = emails.find((email) => email.subject === 'Han comentado tu RVW')!;
        expect(comment.text).toContain('Disco de prueba');
        expect(comment.action?.url).toContain(`http://localhost:3000/reviews/${id}?comentario=`);
        expect(JSON.stringify(emails)).not.toContain('Texto secreto');
        expect(await sentTo(other)).toHaveLength(0);
    });

    it('sin la casilla del email no se manda, y la campana suena igual', async () => {
        const [author, other] = await Promise.all([createUser({ notificationPrefs: { comments: OFF, favs: OFF, follows: OFF } }), createUser()]);
        as(other);
        await followUser(author.id);
        expect(await sentTo(author)).toHaveLength(0);
        expect(await db.$count(notification, eq(notification.userId, author.id))).toBe(1);
    });

    it('solo por email, sin campana', async () => {
        const [author, other] = await Promise.all([createUser({ notificationPrefs: { ...ALL, follows: { bell: false, email: true } } }), createUser()]);
        as(other);
        await followUser(author.id);
        expect(await sentTo(author)).toHaveLength(1);
        expect(await db.$count(notification, eq(notification.userId, author.id))).toBe(0);
    });

    it('lo propio no avisa, ni se escribe a cuentas cerradas o baneadas', async () => {
        const [me, closed, banned] = await Promise.all([1, 2, 3].map(() => createUser({ notificationPrefs: ALL })));
        const id = await publish(me);
        await addComment(id, 'Hola', null);
        await db.update(user).set({ deactivatedAt: new Date() }).where(eq(user.id, closed.id));
        await db.update(user).set({ banned: true }).where(eq(user.id, banned.id));
        for (const who of [closed, banned]) await notify({ userId: who.id, actorId: me.id, type: 'nuevo_seguidor' });
        await settle();
        expect(sendEmail).not.toHaveBeenCalled();
    });

    it('repetir lo mismo no manda otro', async () => {
        const [author, other] = await Promise.all([createUser({ notificationPrefs: ALL }), createUser()]);
        as(other);
        for (let i = 0; i < 3; i++) {
            await followUser(author.id);
            await unfollowUser(author.id);
            await settle();
        }
        expect(await sentTo(author)).toHaveLength(1);
    });

    it('si la campana ya avisó de lo mismo otro día, tampoco se manda', async () => {
        const [withBell, withoutBell, other] = await Promise.all([
            createUser({ notificationPrefs: ALL }), createUser({ notificationPrefs: { ...ALL, follows: { bell: false, email: true } } }), createUser(),
        ]);
        const old = { actorId: other.id, type: 'nuevo_seguidor' as const, read: true, readAt: new Date(), createdAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000) };
        await db.insert(notification).values([{ ...old, userId: withBell.id }, { ...old, userId: withoutBell.id }]);
        as(other);
        await followUser(withBell.id);
        await followUser(withoutBell.id);
        expect(await sentTo(withBell)).toHaveLength(0);
        // Con la campana apagada solo cuenta el máximo de uno al día
        expect(await sentTo(withoutBell)).toHaveLength(1);
    });

    it('como mucho 5 al día por persona', async () => {
        const [author, other] = await Promise.all([createUser({ notificationPrefs: ALL }), createUser()]);
        const id = await publish(author);
        as(other);
        for (let i = 0; i < 7; i++) expect(await addComment(id, `Hola ${i}`, null)).toEqual({});
        expect(await sentTo(author)).toHaveLength(5);
        // En la campana están todos
        expect(await db.$count(notification, eq(notification.userId, author.id))).toBe(7);
    });

    it('nadie puede provocar más de 20 al día', async () => {
        const actor = randomUUID();
        const allowed = await Promise.all(Array.from({ length: 21 }, () => canEmailNotice(randomUUID(), actor, 'nuevo_seguidor')));
        expect(allowed.filter(Boolean)).toHaveLength(20);
    });

    it('si falla el correo, lo demás sigue', async () => {
        const [author, other] = await Promise.all([createUser({ notificationPrefs: ALL }), createUser()]);
        const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
        vi.mocked(sendEmail).mockRejectedValueOnce(new Error('sin conexión'));
        as(other);
        expect(await followUser(author.id)).toEqual({});
        await settle();
        expect(await db.$count(notification, eq(notification.userId, author.id))).toBe(1);
        expect(errors).toHaveBeenCalledOnce();
        errors.mockRestore();
    });
});
