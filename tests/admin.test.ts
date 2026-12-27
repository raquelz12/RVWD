// El panel: nada funciona sin ser admin. Las acciones se sacan de los archivos, así que las nuevas también se prueban
import { readdirSync, readFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { eq } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';
import { GET as getBadges } from '@/app/api/admin/badges/route';
import { setUserRole } from '@/app/admin/actions';
import { publishReview } from '@/app/reviews/actions';
import { db } from '@/db';
import { review, user } from '@/db/schema';
import { requireMember, requireNotOnboarded, requireOnboarded } from '@/lib/session';
import { as, createAlbum, createUser, type TestUser } from './helpers';
import { NOT_FOUND, REDIRECT } from './stubs/next-navigation';

type Action = (...args: unknown[]) => Promise<unknown>;

const serverFiles = readdirSync('src', { recursive: true, encoding: 'utf8' })
    .map((file) => join('src', file))
    .filter((file) => /\.tsx?$/.test(file) && /^\s*['"]use server['"]/.test(readFileSync(file, 'utf8')));

const load = async (files: string[]) => (await Promise.all(files.map(async (file) => {
    const actions = (await import(/* @vite-ignore */ pathToFileURL(file).href)) as Record<string, Action>;
    return Object.entries(actions).map(([name, action]) => ({ name, action }));
}))).flat();

const isAdminFile = (file: string) => file.startsWith(join('src', 'app', 'admin') + sep);
const adminActions = await load(serverFiles.filter(isAdminFile));
const userActions = await load(serverFiles.filter((file) => !isAdminFile(file)));

/** Las únicas que se pueden usar sin sesión. Si hace falta otra, que sea a propósito */
const PUBLIC = ['sendInboxMessage', 'confirmRecovery'];

describe('acciones del panel', () => {
    let normal: TestUser;
    beforeAll(async () => { normal = await createUser(); });

    it('las encuentra', () => expect(adminActions.length).toBeGreaterThanOrEqual(28));

    it.each(adminActions)('$name: ni sin sesión ni con una cuenta normal', async ({ action }) => {
        as(null);
        await expect(action()).rejects.toThrow(NOT_FOUND);
        as(normal);
        await expect(action()).rejects.toThrow(NOT_FOUND);
    });

    it('los contadores del menú tampoco se ven', async () => {
        as(null);
        expect((await getBadges()).status).toBe(404);
        as(normal);
        expect((await getBadges()).status).toBe(404);
    });

    it('un admin sí puede, y no con su propia cuenta', async () => {
        const admin = await createUser({ role: 'admin' });
        as(admin);
        expect((await getBadges()).status).toBe(200);
        expect((await setUserRole(admin.id, 'usuario')).error).toBeTruthy();
        expect((await setUserRole(normal.id, 'admin')).error).toBeUndefined();
        const [row] = await db.select({ role: user.role }).from(user).where(eq(user.id, normal.id));
        expect(row.role).toBe('admin');
    });
});

describe('los admin solo usan el panel', () => {
    it('las páginas personales les llevan allí, y no publican RVWs', async () => {
        const admin = await createUser({ role: 'admin' });
        as(admin);
        await expect(requireMember('/profile')).rejects.toThrow(`${REDIRECT} /admin/dashboard`);
        await expect(requireMember('/settings', '/admin/settings')).rejects.toThrow(`${REDIRECT} /admin/settings`);
        await expect(requireOnboarded('/feed')).rejects.toThrow(`${REDIRECT} /admin/dashboard`);
        await expect(requireNotOnboarded('/onboarding')).rejects.toThrow(`${REDIRECT} /admin/dashboard`);
        expect((await publishReview('album', await createAlbum(), { score: '7', title: 'Título', text: 'Texto' })).error).toBeTruthy();
        expect(await db.$count(review, eq(review.authorId, admin.id))).toBe(0);
    });

    it('las demás cuentas entran como siempre', async () => {
        const who = await createUser();
        as(who);
        expect((await requireMember('/profile')).id).toBe(who.id);
        expect((await requireOnboarded('/feed')).id).toBe(who.id);
    });
});

describe('el resto de acciones', () => {
    it.each(userActions.filter(({ name }) => !PUBLIC.includes(name)))('$name: pide iniciar sesión', async ({ action }) => {
        as(null);
        await expect(action()).rejects.toThrow(REDIRECT);
    });
});
