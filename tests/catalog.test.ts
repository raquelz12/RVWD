// Completar el catálogo con iTunes, y qué enseña el buscador. Las respuestas de fuera son inventadas
import { randomInt, randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/db';
import { album, albumArtist, albumSong, artist, song, songArtist } from '@/db/schema';
import { getAlbumDetails, getArtistDetails, getSongDetails } from '@/lib/api';
import { canConnectionDo } from '@/lib/rateLimit';
import { creditParts } from '@/utils/credit';
import { completeArtist, syncAlbumSongs, syncArtistAlbums, syncItunes } from '@/lib/catalog/store';
import { importMusic, searchMusic } from '@/lib/catalog/search';
import { albumKey, cleanTitle, titleKey } from '@/lib/catalog/titles';
import { as, newIp } from './helpers';

type Item = Record<string, unknown>;
const newId = () => randomInt(1, 2 ** 40);

/** Un disco de iTunes con sus canciones */
function release(artistId: number, collectionName: string, tracks: string[], artistName = 'Alguien', releaseDate = '2025-03-07T12:00:00Z') {
    const collectionId = newId();
    return {
        collectionId,
        album: { wrapperType: 'collection', artistId, artistName, collectionId, collectionName, releaseDate } as Item,
        songs: tracks.map((trackName): Item => ({
            wrapperType: 'track', kind: 'song', artistId, artistName, collectionId, collectionName, releaseDate, trackId: newId(), trackName, trackTimeMillis: 100_000,
        })),
    };
}
type Release = ReturnType<typeof release>;

const realFetch = globalThis.fetch;
/** La base de datos también va por fetch: solo se cambia lo de fuera */
function fakeOutside({ artists = [], releases = [], groups = [], guestOf = {} }: {
    artists?: Item[];
    releases?: Release[];
    groups?: Item[] | null;
    /** Los de otros artistas que salen al pedir los de uno */
    guestOf?: Record<string, Release[]>;
}) {
    return vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
        const url = new URL(input instanceof Request ? input.url : String(input));
        if (url.hostname === 'itunes.apple.com') {
            if (url.pathname === '/search') return Response.json({ results: artists });
            const ids = url.searchParams.get('id')!.split(',');
            const entity = url.searchParams.get('entity');
            if (!entity) return Response.json({ results: artists.filter((a) => ids.includes(String(a.artistId))).map((a) => ({ wrapperType: 'artist', ...a })) });
            const itemsOf = (list: Release[]) => list.flatMap((r) => (entity === 'album' ? [r.album] : r.songs));
            const own = itemsOf(releases).filter((i) => ids.includes(String(i.artistId)) || ids.includes(String(i.collectionId)));
            return Response.json({ results: [...own, ...ids.flatMap((id) => itemsOf(guestOf[id] ?? []))] });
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

    it('reconoce los singles y EPs con algo detrás, y corrige los ya guardados sin cambiar su id', async () => {
        const id = newId();
        const who = await createArtist({ itunesId: String(id) });
        const single = release(id, 'COMBI CHINA - Single (On The Radar)', ['COMBI CHINA - On The Radar']);
        const [old] = await db.insert(album).values({ itunesId: String(single.collectionId), artistId: who.id, name: 'COMBI CHINA - Single (On The Radar)', type: 'album' }).returning();
        fakeOutside({ releases: [
            single,
            release(id, 'Verano - EP [Volumen 1]', ['Uno']),
            // No es el tipo: es parte del nombre
            release(id, 'Vida - Single Malt', ['Dos']),
        ] });
        await syncItunes(who.id);
        const saved = await albumsOf(who.id);
        expect(saved.map((a) => [a.name, a.type])).toEqual([
            ['COMBI CHINA (On The Radar)', 'single'], ['Verano [Volumen 1]', 'ep'], ['Vida - Single Malt', 'album'],
        ]);
        expect(saved[0].id).toBe(old.id);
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
        await syncArtistAlbums([{ id: who.id, mbid: who.mbid! }]);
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
        expect(asked.length).toBeLessThanOrEqual(8);
        const failed = people.filter((_, i) => results[i].status === 'rejected');
        expect(failed.length).toBeGreaterThan(0);
        const [row] = await db.select().from(artist).where(eq(artist.id, failed[0].id));
        expect(row.itunesSyncedAt).toBeNull();
    });
});

describe('los nombres de varios artistas', () => {
    const [ana, anaMena, fito] = [{ id: '1', name: 'Ana' }, { id: '2', name: 'Ana Mena' }, { id: '3', name: 'Fito & Fitipaldis' }];
    const linked = (credit: string, artists: { id: string; name: string }[]) => creditParts(credit, artists).filter((p) => p.artistId).map((p) => [p.text, p.artistId]);

    it('enlaza a cada uno y deja el texto igual', () => {
        const credit = 'Ana Mena, ANA & Otro feat. Fito & Fitipaldis';
        expect(linked(credit, [ana, anaMena, fito])).toEqual([['Ana Mena', '2'], ['ANA', '1'], ['Fito & Fitipaldis', '3']]);
        expect(creditParts(credit, [ana, anaMena, fito]).map((p) => p.text).join('')).toBe(credit);
    });
    it('no enlaza un trozo de otro nombre', () => {
        expect(linked('Ana Mena & Banana', [ana])).toEqual([]);
        expect(creditParts('Ana Mena', [ana])).toEqual([{ text: 'Ana Mena' }]);
    });
});

describe('las colaboraciones', () => {
    /** Uno que ya tenemos, y otro que solo está en iTunes y es el principal de una canción con él */
    async function collaborate() {
        const who = await createArtist({ itunesId: String(newId()) });
        const mainId = newId();
        const mainName = `Principal ${randomUUID().slice(0, 8)}`;
        const both = `${mainName} & ${who.name}`;
        const joint = release(mainId, 'GUAO - Single', ['GUAO'], both);
        const inside = release(mainId, 'Disco ajeno', [`TEMA (feat. ${who.name})`], mainName);
        // Solo la ha escrito
        const written = release(mainId, 'Otra - Single', ['Otra'], mainName);
        const mixed = release(mainId, 'Mezcla', [`GUAO [Mixed]`], both);
        const guests = [joint, inside, written, { ...mixed, album: joint.album }];
        fakeOutside({ artists: [{ artistId: mainId, artistName: mainName }], releases: [joint, inside], guestOf: { [who.itunesId!]: guests } });
        return { who, mainId, mainName, both };
    }

    it('se guardan en el principal, que se crea si falta, y se enlazan', async () => {
        const { who, mainId, mainName, both } = await collaborate();
        await syncItunes(who.id);
        await syncItunes(who.id);
        const [main] = await db.select().from(artist).where(eq(artist.itunesId, String(mainId)));
        expect(main).toMatchObject({ name: mainName, mbid: null, pictureUrl: null });
        expect(await songsOf(who.id)).toEqual([]);
        expect((await songsOf(main.id)).map((s) => [s.name, s.credit])).toEqual([['GUAO', both], ['TEMA', `${mainName} feat. ${who.name}`]]);
        expect(await db.$count(songArtist, eq(songArtist.artistId, who.id))).toBe(2);
        // Del disco ajeno no es artista: solo de una canción
        expect(await db.$count(albumArtist, eq(albumArtist.artistId, who.id))).toBe(1);
    });

    it('salen en su página, en la de la canción y en el buscador', async () => {
        const { who, both } = await collaborate();
        await syncItunes(who.id);
        const page = await getArtistDetails(who.id);
        expect(page!.collaborations.map((c) => [c.type, c.name]).sort()).toEqual([['cancion', 'GUAO'], ['cancion', 'TEMA']]);
        expect(page!.songs).toEqual([]);
        const guao = page!.collaborations.find((c) => c.name === 'GUAO')!;
        const details = await getSongDetails(guao.id);
        expect(details).toMatchObject({ artistNames: both, guests: [{ id: who.id, name: who.name }] });
        const { hits } = await searchMusic(who.name, 10);
        expect(hits.canciones.map((h) => h.title).sort()).toEqual(['GUAO', 'TEMA']);
        expect(hits.canciones.find((h) => h.title === 'GUAO')!.sub).toBe(both);
    });

    it('la misma canción con otro orden de artistas no se repite', async () => {
        const who = await createArtist({ itunesId: String(newId()) });
        const [a, b] = [{ artistId: newId(), artistName: `Uno ${newId()}` }, { artistId: newId(), artistName: `Dos ${newId()}` }];
        const single = release(a.artistId, 'GUAO - Single', [], `${a.artistName}, ${b.artistName} & ${who.name}`);
        const compilation = release(b.artistId, 'Recopilatorio', ['GUAO'], `${b.artistName}, ${a.artistName} & ${who.name}`);
        compilation.songs[0].collectionArtistId = newId();
        const first = release(a.artistId, 'Blam - Single', ['Blam'], `${a.artistName}, ${b.artistName} & ${who.name}`);
        const second = release(b.artistId, 'Círculo', ['Blam', 'INTRO'], `${b.artistName}, ${a.artistName} & ${who.name}`);
        const other = release(a.artistId, 'Otro', ['INTRO'], `${a.artistName} & ${who.name}`);
        fakeOutside({ artists: [a, b], guestOf: { [who.itunesId!]: [single, { ...compilation, album: single.album }, { ...second, album: single.album }, first, { ...other, album: single.album }] } });
        await syncItunes(who.id);
        await syncItunes(who.id);
        const page = await getArtistDetails(who.id);
        const rows = await db
            .select({ name: song.name, main: artist.name, hasAlbum: sql<boolean>`${song.albumId} is not null` })
            .from(songArtist)
            .innerJoin(song, eq(song.id, songArtist.songId))
            .innerJoin(artist, eq(artist.id, song.artistId))
            .where(eq(songArtist.artistId, who.id));
        expect(rows.filter((r) => r.name === 'GUAO')).toEqual([{ name: 'GUAO', main: a.artistName, hasAlbum: true }]);
        expect(rows.filter((r) => r.name === 'Blam')).toEqual([{ name: 'Blam', main: a.artistName, hasAlbum: true }]);
        expect(page!.collaborations.filter((c) => c.name === 'GUAO')).toHaveLength(1);
    });

    it('si el principal ya estaba, no se crea otro, y si llega a MusicBrainz es el mismo', async () => {
        const { who, mainId, mainName } = await collaborate();
        const main = await createArtist({ name: mainName.toUpperCase() });
        await syncItunes(who.id);
        expect(await db.$count(artist, eq(artist.itunesId, String(mainId)))).toBe(0);
        expect(await songsOf(main.id)).toHaveLength(2);

        const [only] = await db.insert(artist).values({ itunesId: String(newId()), name: `Solo ${randomUUID()}` }).returning();
        const mbid = randomUUID();
        fakeOutside({ groups: [{ id: randomUUID(), title: 'A medias', 'primary-type': 'Album', 'artist-credit': [
            { artist: { id: mbid, name: only.name }, joinphrase: ' & ' }, { artist: { id: who.mbid, name: who.name } },
        ] }] });
        await syncArtistAlbums([{ id: who.id, mbid: who.mbid! }]);
        const [adopted] = await db.select().from(artist).where(eq(artist.id, only.id));
        expect(adopted.mbid).toBe(mbid);
        const [half] = await albumsOf(only.id);
        expect(half.credit).toBe(`${only.name} & ${who.name}`);
        expect(await db.$count(albumArtist, eq(albumArtist.albumId, half.id))).toBe(1);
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

describe('el límite por conexión', () => {
    it('artistas y discos sin completar: 150 al día, y después se enseña lo que haya sin preguntar fuera', async () => {
        const name = `Artista ${randomUUID()}`;
        const [{ id: artistId }] = await db.insert(artist).values({ itunesId: randomUUID(), name }).returning({ id: artist.id });
        const [{ id: albumId }] = await db.insert(album).values({ itunesId: randomUUID(), artistId, name: 'Disco' }).returning({ id: album.id });
        const ip = newIp();
        as(null, ip);
        const allowed = await Promise.all(Array.from({ length: 151 }, () => canConnectionDo('catalogLoad')));
        expect(allowed.filter(Boolean)).toHaveLength(150);

        const realFetch = globalThis.fetch;
        const outside: string[] = [];
        const fetched = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
            const { hostname } = new URL(input instanceof Request ? input.url : String(input));
            if (!/itunes|musicbrainz/.test(hostname)) return realFetch(input, init);
            outside.push(hostname);
            return Response.json({ results: [] });
        });
        try {
            expect((await getArtistDetails(artistId))?.albums).toHaveLength(1);
            expect((await getAlbumDetails(albumId))?.songsUnavailable).toBe(true);
            expect((await importMusic(name, null, [])).isComplete).toBe(false);
            expect(outside).toEqual([]);
            // Desde otra conexión sí se pregunta
            as(null);
            await getArtistDetails(artistId);
            expect(outside).toContain('itunes.apple.com');
        } finally {
            fetched.mockRestore();
        }
    });
});
