// Completar el catálogo con iTunes, y qué enseña el buscador. Las respuestas de fuera son inventadas
import { randomInt, randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/db';
import { album, albumSong, artist, song } from '@/db/schema';
import { completeArtist, syncAlbumSongs, syncArtistAlbums, syncItunes } from '@/lib/catalog/store';
import { searchMusic } from '@/lib/catalog/search';
import { albumKey, cleanTitle, titleKey } from '@/lib/catalog/titles';

type Item = Record<string, unknown>;
const newId = () => randomInt(1, 2 ** 40);

/** Un disco de iTunes con sus canciones */
function release(artistId: number, collectionName: string, tracks: string[], releaseDate = '2025-03-07T12:00:00Z') {
    const collectionId = newId();
    return {
        collectionId,
        album: { wrapperType: 'collection', artistId, collectionId, collectionName, releaseDate } as Item,
        songs: tracks.map((trackName): Item => ({
            wrapperType: 'track', kind: 'song', artistId, collectionId, trackId: newId(), trackName, trackTimeMillis: 100_000,
        })),
    };
}
type Release = ReturnType<typeof release>;

const realFetch = globalThis.fetch;
/** La base de datos también va por fetch: solo se cambia lo de fuera */
function fakeOutside({ artists = [], releases = [], groups = [] }: { artists?: Item[]; releases?: Release[]; groups?: Item[] | null }) {
    return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
        const url = new URL(input instanceof Request ? input.url : String(input));
        if (url.hostname === 'itunes.apple.com') {
            if (url.pathname === '/search') return Response.json({ results: artists });
            const ids = url.searchParams.get('id')!.split(',');
            const items = releases.flatMap((r) => (url.searchParams.get('entity') === 'album' ? [r.album] : r.songs));
            return Response.json({ results: items.filter((i) => ids.includes(String(i.artistId)) || ids.includes(String(i.collectionId))) });
        }
        // null: MusicBrainz no funciona
        if (url.hostname === 'musicbrainz.org' && !groups) return new Response(null, { status: 400 });
        if (url.hostname === 'musicbrainz.org') return Response.json({ count: groups!.length, 'release-groups': groups });
        if (url.hostname === 'coverartarchive.org') return new Response(null, { status: 307 });
        return realFetch(input, init);
    });
}

async function createArtist(values: Partial<typeof artist.$inferInsert> = {}) {
    const name = values.name ?? `Artista ${randomUUID().slice(0, 8)}`;
    const [row] = await db.insert(artist).values({ mbid: randomUUID(), albumsSyncedAt: new Date(), ...values, name }).returning();
    return row;
}
const albumsOf = (artistId: string) => db.select().from(album).where(eq(album.artistId, artistId)).orderBy(album.name, album.type);
const songsOf = (artistId: string) => db.select().from(song).where(eq(song.artistId, artistId)).orderBy(song.name);

beforeEach(async () => {
    await db.execute(sql`delete from api_slot`);
});
afterEach(() => {
    vi.restoreAllMocks();
});

describe('comparar títulos', () => {
    it('quita lo que añade iTunes', () => {
        expect(cleanTitle('CORIYO (feat. NaboriNyah)')).toBe('CORIYO');
        expect(cleanTitle('\u2060No Dejo Las Drogas')).toBe('No Dejo Las Drogas');
        expect(titleKey('Motomami (Deluxe Edition)')).toBe(titleKey('MOTOMAMI'));
        expect(titleKey('ALL WHITE REMIX (feat. X) [BONUS TRACK]')).toBe(titleKey('All White (Remix)'));
    });
    it('no junta lo que es distinto', () => {
        expect(titleKey('ALL WHITE')).not.toBe(titleKey('ALL WHITE (REMIX)'));
        expect(titleKey('???')).not.toBe(titleKey('!!!'));
        expect(albumKey('Nombre', 'single')).not.toBe(albumKey('Nombre', 'album'));
        expect(albumKey('Nombre', 'ep')).toBe(albumKey('Nombre', 'album'));
    });
});

describe('completar con iTunes', () => {
    it('añade lo que falta sin repetir lo que ya está', async () => {
        const who = await createArtist({ disambiguation: 'otro' });
        const [single] = await db.insert(album).values({ mbid: randomUUID(), artistId: who.id, name: 'BUKELE', type: 'single' }).returning();
        await db.insert(song).values({ mbid: randomUUID(), artistId: who.id, albumId: single.id, name: 'BUKELE' });
        const id = newId();
        fakeOutside({
            artists: [{ artistId: id, artistName: who.name.toUpperCase() }],
            releases: [
                // El single no está suelto: solo se reconoce al artista por la canción
                release(id, 'LA AMENAZA', ['BUKELE', 'LUKA (feat. Alguien)']),
                release(id, 'LA AMENAZA (Deluxe)', ['BUKELE', 'LUKA']),
                release(id, 'Fluye - Single', ['Fluye']),
                release(id, 'Flexeo - EP', ['Charro']),
                release(id, 'En Vivo en Madrid', ['Directo']),
                release(newId(), 'De otro - Single', ['De otro']),
            ],
        });
        await syncItunes(who.id);
        await syncItunes(who.id);
        expect((await albumsOf(who.id)).map((a) => [a.name, a.type]).sort()).toEqual([
            ['BUKELE', 'single'], ['Flexeo', 'ep'], ['Fluye', 'single'], ['LA AMENAZA', 'album'],
        ]);
        expect((await songsOf(who.id)).map((s) => s.name).sort()).toEqual(['BUKELE', 'Charro', 'Fluye', 'LUKA']);
        // Sin portadas de iTunes
        expect((await albumsOf(who.id)).every((a) => a.coverUrl === null)).toBe(true);
        const [saved] = await db.select().from(artist).where(eq(artist.id, who.id));
        expect(saved.itunesId).toBe(String(id));
        expect(saved.itunesSyncedAt).not.toBeNull();
    });

    it('entre los que se llaman igual, el que tiene los mismos títulos', async () => {
        const who = await createArtist();
        await db.insert(album).values({ mbid: randomUUID(), artistId: who.id, name: 'El mío', type: 'album' });
        const [other, own] = [newId(), newId()];
        fakeOutside({
            artists: [other, own].map((artistId) => ({ artistId, artistName: who.name })),
            releases: [release(other, 'Ajeno', ['A']), release(own, 'El mío', ['B']), release(own, 'El nuevo', ['C'])],
        });
        await syncItunes(who.id);
        expect((await albumsOf(who.id)).map((a) => a.name)).toEqual(['El mío', 'El nuevo']);
    });

    it('si no se sabe cuál es, no se añade nada', async () => {
        const who = await createArtist({ disambiguation: 'hay varios' });
        const id = newId();
        fakeOutside({ artists: [{ artistId: id, artistName: who.name }], releases: [release(id, 'Ajeno', ['A'])] });
        await syncItunes(who.id);
        expect(await albumsOf(who.id)).toEqual([]);
        const [saved] = await db.select().from(artist).where(eq(artist.id, who.id));
        expect(saved.itunesId).toBeNull();
        expect(saved.itunesSyncedAt).not.toBeNull();
    });

    it('las canciones de un disco que solo está en iTunes, en orden', async () => {
        const who = await createArtist();
        const id = newId();
        fakeOutside({ artists: [{ artistId: id, artistName: who.name }], releases: [release(id, 'Disco', ['Zeta', 'Alfa', 'Media'])] });
        await syncItunes(who.id);
        const [target] = await albumsOf(who.id);
        expect(await syncAlbumSongs(target)).toBe(3);
        const list = await db
            .select({ name: song.name })
            .from(albumSong)
            .innerJoin(song, eq(song.id, albumSong.songId))
            .where(eq(albumSong.albumId, target.id))
            .orderBy(albumSong.position);
        expect(list.map((s) => s.name)).toEqual(['Zeta', 'Alfa', 'Media']);
        expect(await songsOf(who.id)).toHaveLength(3);
    });

    it('si después llega a MusicBrainz, es el mismo disco con el mismo id', async () => {
        const who = await createArtist();
        const id = newId();
        const mbid = randomUUID();
        fakeOutside({
            artists: [{ artistId: id, artistName: who.name }],
            releases: [release(id, 'Disco', ['Uno'])],
            groups: [{ id: mbid, title: 'DISCO', 'primary-type': 'Album', 'first-release-date': '2025-03-07', 'artist-credit': [{ artist: { id: who.mbid, name: who.name } }] }],
        });
        await syncItunes(who.id);
        const [before] = await albumsOf(who.id);
        expect(before.mbid).toBeNull();
        await syncArtistAlbums([who]);
        const after = await albumsOf(who.id);
        expect(after).toHaveLength(1);
        expect(after[0]).toMatchObject({ id: before.id, mbid });
        expect(after[0].coverUrl).toContain('coverartarchive.org');
    });

    it('si MusicBrainz no funciona, iTunes completa a quien ya conocemos', async () => {
        const who = await createArtist({ albumsSyncedAt: null });
        await db.insert(album).values({ mbid: randomUUID(), artistId: who.id, name: 'Conocido', type: 'single' });
        const id = newId();
        fakeOutside({
            artists: [{ artistId: id, artistName: who.name }],
            releases: [release(id, 'Conocido - Single', ['Conocido']), release(id, 'El álbum', ['A'])],
            groups: null,
        });
        await expect(completeArtist(who)).rejects.toThrow();
        expect((await albumsOf(who.id)).map((a) => a.name)).toEqual(['Conocido', 'El álbum']);
        // Sigue pendiente de MusicBrainz
        const [saved] = await db.select().from(artist).where(eq(artist.id, who.id));
        expect(saved.albumsSyncedAt).toBeNull();
    });

    it('no pasa del límite de iTunes, y lo que falla se puede repetir', async () => {
        const fetched = fakeOutside({});
        const people = await Promise.all(Array.from({ length: 6 }, () => createArtist()));
        const results = await Promise.allSettled(people.map((who) => completeArtist(who)));
        const asked = fetched.mock.calls.filter(([url]) => String(url).includes('itunes.apple.com'));
        expect(asked.length).toBeLessThanOrEqual(3);
        const failed = people.filter((_, i) => results[i].status === 'rejected');
        expect(failed.length).toBeGreaterThan(0);
        const [row] = await db.select().from(artist).where(eq(artist.id, failed[0].id));
        expect(row.itunesSyncedAt).toBeNull();
    });
});

describe('el buscador', () => {
    it('los singles no salen en Álbumes, y en Canciones solo si falta su canción', async () => {
        const who = await createArtist({ itunesSyncedAt: new Date() });
        const [withSong] = await db.insert(album).values([
            { mbid: randomUUID(), artistId: who.id, name: 'Con canción', type: 'single' as const },
            { mbid: randomUUID(), artistId: who.id, name: 'Sin canción', type: 'single' as const },
            { mbid: randomUUID(), artistId: who.id, name: 'El disco', type: 'album' as const },
        ]).returning();
        await db.insert(song).values({ mbid: randomUUID(), artistId: who.id, albumId: withSong.id, name: 'Con canción' });
        const { hits, isExact, isIncomplete } = await searchMusic(who.name, 10);
        expect(hits.albumes.map((h) => h.title)).toEqual(['El disco']);
        expect(hits.canciones.map((h) => [h.title, h.card]).sort()).toEqual([['Con canción', 'cancion'], ['Sin canción', 'single']]);
        expect(isExact).toBe(true);
        expect(isIncomplete).toBe(false);
        // Para elegir una canción tiene que ser una canción
        const picker = await searchMusic(who.name, 10, undefined, true);
        expect(picker.hits.canciones.map((h) => h.card)).toEqual(['cancion']);
    });

    it('sabe si al artista le falta discografía', async () => {
        const who = await createArtist();
        expect(await searchMusic(who.name, 10)).toMatchObject({ isExact: true, isIncomplete: true });
        await db.update(artist).set({ itunesSyncedAt: new Date(Date.now() - 8 * 24 * 60 * 60 * 1000) }).where(eq(artist.id, who.id));
        expect((await searchMusic(who.name, 10)).isIncomplete).toBe(true);
    });
});
