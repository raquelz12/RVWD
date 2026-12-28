// Los límites de src/lib/rateLimit.ts
import { randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { describe, expect, it, vi } from 'vitest';
import { addComment } from '@/app/actions/comments';
import type { NextRequest } from 'next/server';
import { sendInboxMessage } from '@/app/actions/inbox';
import { GET as searchPreview } from '@/app/api/search/route';
import { GET as searchPicker } from '@/app/api/search/music/route';
import { publishReview, updateReview } from '@/app/reviews/actions';
import { deleteAccount } from '@/app/settings/actions';
import { db } from '@/db';
import { rateLimit, user } from '@/db/schema';
import { importMusic } from '@/lib/catalog/search';
import { authRateLimitStorage, canConnectionDo, canUserDo, consume, deleteOldLimits, TOO_MANY } from '@/lib/rateLimit';
import { as, authRequest, createAlbum, createUser, login, newIp, PASSWORD } from './helpers';

const times = async <T>(count: number, run: (i: number) => Promise<T>) => {
    const results: T[] = [];
    for (let i = 0; i < count; i++) results.push(await run(i));
    return results;
};
const RULE = { window: 60, max: 3 };

describe('el contador', () => {
    it('no se puede saltar con intentos a la vez', async () => {
        const key = randomUUID();
        const results = await Promise.all(Array.from({ length: 12 }, () => consume(key, RULE)));
        expect(results.filter((r) => r.allowed)).toHaveLength(3);
        const wait = results.find((r) => !r.allowed)?.retryAfter;
        expect(wait).toBeGreaterThan(0);
        expect(wait).toBeLessThanOrEqual(60);
    });

    it('vuelve a empezar al pasar el tiempo', async () => {
        const key = randomUUID();
        const rule = { window: 1, max: 1 };
        expect((await consume(key, rule)).allowed).toBe(true);
        await new Promise((resolve) => setTimeout(resolve, 1200));
        expect((await consume(key, rule)).allowed).toBe(true);
    });

    it('la limpieza quita solo los que ya no cuentan', async () => {
        const old = randomUUID();
        const current = randomUUID();
        await db.insert(rateLimit).values([
            { key: old, count: 1, resetsAt: new Date(Date.now() - 60_000) },
            { key: current, count: 1, resetsAt: new Date(Date.now() + 600_000) },
        ]);
        await deleteOldLimits();
        expect(await db.$count(rateLimit, eq(rateLimit.key, old))).toBe(0);
        expect(await db.$count(rateLimit, eq(rateLimit.key, current))).toBe(1);
    });

    it('si no se sabe la conexión, el límite es más alto', async () => {
        const results = await times(4, () => authRateLimitStorage.consume(`no-trusted-ip|/${randomUUID()}`, RULE));
        expect(results.every((r) => r.allowed)).toBe(true);
        const key = `no-trusted-ip|/${randomUUID()}`;
        const many = await Promise.all(Array.from({ length: 61 }, () => authRateLimitStorage.consume(key, RULE)));
        expect(many.filter((r) => r.allowed)).toHaveLength(60);
    });
});

describe('por conexión', () => {
    it('login: 10 intentos, y desde otra conexión se puede seguir entrando', async () => {
        const who = await createUser();
        const ip = newIp();
        const failed = await times(10, () => login(who.username, 'Otra-clave-1', ip));
        expect(failed.map((r) => r.status)).toEqual(Array(10).fill(401));
        expect((await login(who.username, PASSWORD, ip)).status).toBe(429);
        expect((await login(who.username, PASSWORD)).status).toBe(200);
        // La IP no se guarda
        const [{ found }] = (await db.execute<{ found: number }>(sql`select count(*)::int as found from rate_limit where key like ${`%${ip}%`}`)).rows;
        expect(found).toBe(0);
    });

    it('registro: 10 por hora', async () => {
        const ip = newIp();
        const signUp = () => authRequest('/sign-up/email', { ip, body: { email: 'no-es-un-email', password: PASSWORD, name: 'A' } });
        expect((await times(10, signUp)).some((r) => r.status === 429)).toBe(false);
        expect((await signUp()).status).toBe(429);
    });

    it('recuperar contraseña: 3 cada 15 minutos', async () => {
        const ip = newIp();
        const reset = () => authRequest('/request-password-reset', { ip, body: { email: 'nadie@tests.invalid' } });
        expect((await times(3, reset)).map((r) => r.status)).toEqual([200, 200, 200]);
        expect((await reset()).status).toBe(429);
    });

    it('contacto: 5 por hora aunque se cambie de email', async () => {
        const ip = newIp();
        const send = (i: number) => sendInboxMessage({ type: 'contacto', name: 'Ana', email: `${randomUUID()}-${i}@tests.invalid`, category: 'duda', message: 'Hola', website: '' });
        as(null, ip);
        expect(await times(5, send)).toEqual(Array(5).fill({}));
        expect((await send(5)).error).toBeTruthy();
        as(null);
        expect(await send(6)).toEqual({});
    });

    it('buscador: 120 por minuto entre el desplegable y elegir música', async () => {
        const ip = newIp();
        const request = (path: string) => ({ nextUrl: new URL(`http://localhost:3000${path}`) }) as unknown as NextRequest;
        as(null, ip);
        expect((await searchPreview(request('/api/search?q=hola'))).status).toBe(200);
        await Promise.all(Array.from({ length: 119 }, () => canConnectionDo('search')));
        expect((await searchPreview(request('/api/search?q=hola'))).status).toBe(429);
        expect((await searchPicker(request('/api/search/music?tipo=canciones&q=hola'))).status).toBe(429);
        as(null);
        expect((await searchPreview(request('/api/search?q=hola'))).status).toBe(200);
    });
});

describe('por cuenta', () => {
    it('publicar: 10 por minuto entre RVWs y comentarios, también al editar', async () => {
        const [who, other] = await Promise.all([createUser(), createUser()]);
        const albumId = await createAlbum();
        const input = { score: '7', title: 'Título', text: 'Texto' };
        as(who);
        const { id } = await publishReview('album', albumId, input);
        expect(await times(5, () => addComment(id!, 'Hola', null))).toEqual(Array(5).fill({}));
        expect(await times(4, () => updateReview(id!, input))).toEqual(Array(4).fill({}));
        expect(await addComment(id!, 'Hola', null)).toEqual({ error: TOO_MANY });
        expect(await updateReview(id!, input)).toEqual({ error: TOO_MANY });
        as(other);
        expect(await addComment(id!, 'Hola', null)).toEqual({});
    });

    it('eliminar la cuenta: 5 contraseñas, y luego ni con la buena', async () => {
        const who = await createUser();
        as(who);
        expect(await times(5, () => deleteAccount('Otra-clave-1', false))).toEqual(Array(5).fill({ error: 'La contraseña no es correcta.' }));
        expect((await deleteAccount(PASSWORD, false)).error).toMatch(/demasiados intentos/);
        const [row] = await db.select({ deactivatedAt: user.deactivatedAt }).from(user).where(eq(user.id, who.id));
        expect(row.deactivatedAt).toBeNull();
    });

    it('MusicBrainz: 20 por minuto, y después no se le pregunta', async () => {
        const id = randomUUID();
        const allowed = await Promise.all(Array.from({ length: 21 }, () => canUserDo('musicSearch', id)));
        expect(allowed.filter(Boolean)).toHaveLength(20);
        const fetched = vi.spyOn(globalThis, 'fetch');
        await importMusic('un disco cualquiera', id, ['albumes']);
        expect(fetched.mock.calls.some(([url]) => String(url).includes('musicbrainz'))).toBe(false);
        fetched.mockRestore();
    });
});
