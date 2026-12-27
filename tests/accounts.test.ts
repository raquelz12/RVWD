// Quién entra, qué trae la descarga de datos y las tareas diarias
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { addComment } from '@/app/actions/comments';
import { sendReport } from '@/app/actions/reports';
import { banUser, reactivateUser } from '@/app/admin/actions';
import { GET as exportData } from '@/app/api/account/export/route';
import { GET as adminDigest } from '@/app/api/cron/admin-digest/route';
import { GET as deleteAccounts } from '@/app/api/cron/delete-accounts/route';
import { GET as refreshAlbums } from '@/app/api/cron/refresh-albums/route';
import { BAN_REASONS } from '@/app/lib/adminModeration';
import { publishReview } from '@/app/reviews/actions';
import { db } from '@/db';
import { user } from '@/db/schema';
import { getSessionUser } from '@/lib/session';
import { as, createAlbum, createUser, login } from './helpers';

describe('entrar', () => {
    it('con la contraseña mal o sin confirmar el email, no', async () => {
        const who = await createUser();
        expect((await login(who.username, 'Otra-clave-1')).status).toBe(401);
        await db.update(user).set({ emailVerified: false }).where(eq(user.id, who.id));
        expect((await login(who.username)).status).toBe(403);
    });

    it('una cuenta baneada no entra, y se cierran sus sesiones', async () => {
        const [admin, who] = await Promise.all([createUser({ role: 'admin' }), createUser()]);
        as(who);
        expect((await getSessionUser())?.id).toBe(who.id);
        as(admin);
        expect(await banUser(who.id, BAN_REASONS[0].value)).toEqual({});
        as(who);
        expect(await getSessionUser()).toBeNull();
        expect((await login(who.username)).status).toBe(403);
        as(admin);
        expect(await reactivateUser(who.id, false)).toEqual({});
        expect((await login(who.username)).status).toBe(200);
    });
});

describe('descargar mis datos', () => {
    it('pide sesión y solo trae lo propio', async () => {
        as(null);
        expect((await exportData()).status).toBe(401);

        const [me, other] = await Promise.all([createUser(), createUser()]);
        const albumId = await createAlbum();
        as(me);
        const mine = await publishReview('album', albumId, { score: '8', title: 'Mi título', text: 'Mi texto' });
        as(other);
        const theirs = await publishReview('album', albumId, { score: '2', title: 'Título ajeno', text: 'Texto ajeno' });
        expect(mine.id && theirs.id).toBeTruthy();
        expect(await addComment(mine.id!, 'Comentario ajeno', null)).toEqual({});
        expect(await sendReport('rvw', mine.id!, 'spam', 'Detalle de la denuncia')).toEqual({});

        as(me);
        const response = await exportData();
        const text = await response.text();
        const data = JSON.parse(text);
        expect(response.status).toBe(200);
        expect(data.cuenta.email).toBe(me.email);
        expect(data.rvws).toHaveLength(1);
        expect(data.rvws[0].titulo).toBe('Mi título');
        expect(data.comentarios).toHaveLength(0);
        // Ni lo de la otra persona, ni que ha denunciado, ni nada con lo que entrar
        for (const secret of ['ajeno', other.email, other.username, 'Detalle de la denuncia', 'password', 'token']) expect(text).not.toContain(secret);
    });
});

describe('tareas diarias', () => {
    const request = (authorization?: string) => new Request('http://localhost:3000/api/cron', { headers: authorization ? { authorization } : {} });

    it.each([['admin-digest', adminDigest], ['delete-accounts', deleteAccounts], ['refresh-albums', refreshAlbums]])('%s: no se ejecuta sin su clave', async (_name, run) => {
        for (const sent of [undefined, 'Bearer ', 'Bearer otra', process.env.CRON_SECRET]) expect((await run(request(sent))).status).toBe(401);
    });

    it('delete-accounts: con la clave, sí', async () => {
        expect((await deleteAccounts(request(`Bearer ${process.env.CRON_SECRET}`))).status).toBe(200);
    });
});
