// Lo que ven los buscadores y las vistas previas: nada que no sea público
import { eq } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';
import robots from '@/app/robots';
import sitemap from '@/app/sitemap';
import { publishReview } from '@/app/reviews/actions';
import { db } from '@/db';
import { album, follow, review, user } from '@/db/schema';
import { adminMetadata, mediaMetadata, NO_INDEX, reviewMetadata, userMetadata } from '@/lib/seo';
import { as, createAlbum, createUser, type TestUser } from './helpers';

async function publish(who: TestUser) {
    const albumId = await createAlbum();
    as(who);
    const { id } = await publishReview('album', albumId, { score: '7.5', title: 'Título secreto', text: 'Texto secreto\n'.repeat(30) });
    return { id: id!, albumId };
}

const urls = async () => (await sitemap()).map(({ url }) => url);

describe('RVWs', () => {
    let open: TestUser;
    let locked: TestUser;
    let shown: { id: string; albumId: string };
    let hidden: { id: string; albumId: string };
    beforeAll(async () => {
        [open, locked] = await Promise.all([createUser(), createUser({ privacy: 'privada' })]);
        shown = await publish(open);
        hidden = await publish(locked);
    });

    it('una pública sale con su autor, y en el mapa con su música', async () => {
        const meta = await reviewMetadata(shown.id);
        expect(meta.title).toBe('Título secreto: RVW de Disco de prueba, de Artista de prueba');
        expect(meta.description).toContain(`@${open.username} le pone un 7.5. Texto secreto`);
        expect(meta.description!.length).toBeLessThanOrEqual(160);
        expect(meta.robots).toBeUndefined();
        expect(meta.alternates?.canonical).toBe(`/reviews/${shown.id}`);
        expect(await urls()).toEqual(expect.arrayContaining([`http://localhost:3000/reviews/${shown.id}`, `http://localhost:3000/album/${shown.albumId}`]));
    });

    it('una de cuenta privada no, aunque la abra quien puede verla', async () => {
        const follower = await createUser();
        await db.insert(follow).values({ followerId: follower.id, followingId: locked.id });
        for (const viewer of [null, follower, locked]) {
            as(viewer);
            expect(await reviewMetadata(hidden.id)).toEqual({ title: 'RVW', robots: NO_INDEX });
        }
        const listed = (await urls()).join(' ');
        expect(listed).not.toContain(hidden.id);
        // Ni su música: diría que alguien la ha reseñado
        expect(listed).not.toContain(hidden.albumId);
    });

    it('deja de salir al ocultarla o al hacer privada la cuenta', async () => {
        const author = await createUser();
        const [first, second] = [await publish(author), await publish(author)];
        await db.update(review).set({ status: 'oculta' }).where(eq(review.id, first.id));
        expect(await reviewMetadata(first.id)).toEqual({ title: 'RVW', robots: NO_INDEX });
        expect((await urls()).join(' ')).not.toContain(first.id);
        await db.update(user).set({ privacy: 'privada' }).where(eq(user.id, author.id));
        expect(await reviewMetadata(second.id)).toEqual({ title: 'RVW', robots: NO_INDEX });
        expect((await urls()).join(' ')).not.toContain(second.id);
    });
});

describe('lo demás', () => {
    it('la música sale con su portada o, si no tiene, con la imagen del logo', async () => {
        const id = await createAlbum();
        const images = async () => (await mediaMetadata('album', id)).openGraph?.images;
        expect(await images()).toEqual(['/opengraph-image']);
        await db.update(album).set({ coverUrl: 'https://ejemplo.invalid/portada.jpg' }).where(eq(album.id, id));
        expect((await mediaMetadata('album', id)).title).toBe('Disco de prueba, de Artista de prueba');
        expect(await mediaMetadata('album', 'no-existe')).toMatchObject({ robots: NO_INDEX });
    });

    it('los perfiles no salen en Google ni en el mapa', async () => {
        expect(await userMetadata()({ params: Promise.resolve({ username: 'ana' }) })).toEqual({ title: '@ana', robots: NO_INDEX });
        expect((await urls()).some((url) => /\/(user|profile|admin)/.test(url))).toBe(false);
    });

    it('el panel no se descubre por el título ni por robots.txt', async () => {
        const title = adminMetadata('Denuncias');
        for (const viewer of [null, await createUser()]) {
            as(viewer);
            expect(await title()).toEqual({ title: 'Página no encontrada', robots: NO_INDEX });
        }
        as(await createUser({ role: 'admin' }));
        expect((await title()).title).toBe('Denuncias · Admin');
        expect(JSON.stringify(robots())).not.toContain('admin');
    });
});
