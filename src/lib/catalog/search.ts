// Buscador de música. Primero lo que ya tenemos (al momento) y, en /search, también MusicBrainz e iTunes:
// lo que encuentran se guarda en el catálogo. Solo para el servidor.
import 'server-only';
import { unstable_cache } from 'next/cache';
import { headers } from 'next/headers';
import { after } from 'next/server';
import { and, desc, eq, inArray, isNull, ne, or, sql, type SQL } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import { db } from '@/db';
import { album, artist, song } from '@/db/schema';
import type { SearchHit } from '@/app/lib/search';
import { fold, toWords } from '@/utils/fold';
import { foldedText } from '../foldedText';
import { canConnectionDo, canUserDo } from '../rateLimit';
import { artistPicture, toArtistPictureUrl } from './artistPicture';
import { toCoverUrl } from './coverUrl';
import { BusyError, sleep } from './http';
import { searchAlbums, searchArtists, searchSongs } from './musicbrainz';
import { completeArtist, saveFoundAlbums, saveFoundArtists, saveFoundSongs, syncArtistAlbums } from './store';
import { isUniqueAlbum } from './uniqueAlbum';

export type MusicType = 'canciones' | 'albumes' | 'artistas';
type FoundIds = Record<MusicType, string[]>;

export interface MusicResults {
    hits: Record<MusicType, SearchHit[]>;
    /** Está justo lo buscado (el artista, o la canción con su artista): no hace falta preguntar fuera */
    isExact: boolean;
    /** Está el artista, pero le puede faltar discografía */
    isIncomplete: boolean;
}

const NOTHING: FoundIds = { canciones: [], albumes: [], artistas: [] };

const MAX_WORDS = 8;

/** Pasado este tiempo, al buscar a un artista se vuelve a mirar si tiene algo nuevo */
const isOutdated = sql<boolean>`((${artist.mbid} is not null and ${artist.albumsSyncedAt} is null) or ${artist.itunesSyncedAt} is null or ${artist.itunesSyncedAt} < now() - interval '7 days')`;

const hasWords = (text: SQL, words: string[]) => and(...words.map((word) => sql`strpos(${text}, ${word}) > 0`));

/** 0 = es justo lo buscado, 1 = lo buscado es esto y algo más (el artista), 2 = empieza así, 3 = lo contiene, 4 = otra cosa */
const rankOf = (name: SQL, query: string) => sql<number>`case
    when ${name} = ${query} then 0
    when strpos(' ' || ${query} || ' ', ' ' || ${name} || ' ') > 0 then 1
    when starts_with(${name}, ${query}) then 2
    when strpos(${name}, ${query}) > 0 then 3
    else 4 end`;

/** A igualdad de coincidencia, en el orden de MusicBrainz (los más conocidos primero) */
function sortFound<T extends { id: string; rank: number }>(rows: T[], ids: string[]): T[] {
    const order = new Map(ids.map((id, i) => [id, i]));
    return rows.sort((a, b) => a.rank - b.rank || (order.get(a.id) ?? ids.length) - (order.get(b.id) ?? ids.length));
}

const isFound = (column: AnyPgColumn, ids: string[]) => (ids.length > 0 ? inArray(column, ids) : undefined);
const foundFirst = (column: AnyPgColumn, ids: string[]) => (ids.length > 0 ? [desc(inArray(column, ids))] : []);

/**
 * Busca en nuestro catálogo. Los singles salen con las canciones, y solo si su canción no está: ya sale ella.
 * onlySongs: sin esos singles, para elegir una canción. found: lo que acaba de llegar de fuera, que sale aunque el nombre no coincida (un alias)
 */
export async function searchMusic(rawQuery: string, limit: number, found: FoundIds = NOTHING, onlySongs = false): Promise<MusicResults> {
    const query = fold(rawQuery.trim()).replace(/\s+/g, ' ');
    const words = toWords(query).slice(0, MAX_WORDS);
    if (words.length === 0) return { hits: { canciones: [], albumes: [], artistas: [] }, isExact: false, isIncomplete: false };

    const artistName = foldedText(artist.name);
    const albumName = foldedText(album.name);
    const songName = foldedText(song.name);
    // Los nombres de todos, no solo el del principal
    const songArtists = sql<string>`coalesce(${song.credit}, ${artist.name})`;
    const albumArtists = sql<string>`coalesce(${album.credit}, ${artist.name})`;
    const artistRank = rankOf(artistName, query);
    const albumRank = rankOf(albumName, query);
    const songRank = rankOf(songName, query);

    const matchesAlbum = or(hasWords(sql`(${albumName} || ' ' || ${artistName} || ' ' || ${foldedText(albumArtists)})`, words), isFound(album.id, found.albumes));
    const findAlbums = (where: SQL | undefined) => db
        .select({ id: album.id, name: album.name, type: album.type, artist: albumArtists, imageUrl: album.coverUrl, rank: albumRank })
        .from(album)
        .innerJoin(artist, eq(artist.id, album.artistId))
        .where(and(matchesAlbum, isUniqueAlbum, where))
        .orderBy(albumRank, ...foundFirst(album.id, found.albumes), sql`${album.releaseDate} desc nulls last`, album.id)
        .limit(limit);
    const hasNoSong = sql`not exists (
        select 1 from song s where s.artist_id = album.artist_id
            and (s.album_id = album.id or ${foldedText(sql`s.name`)} = ${foldedText(sql`album.name`)})
    )`;

    const [songs, albums, singles, artists] = await Promise.all([
        db
            .select({ id: song.id, name: song.name, artist: songArtists, imageUrl: album.coverUrl, rank: songRank })
            .from(song)
            .innerJoin(artist, eq(artist.id, song.artistId))
            .leftJoin(album, eq(album.id, song.albumId))
            .where(or(hasWords(sql`(${songName} || ' ' || ${artistName} || ' ' || ${foldedText(songArtists)})`, words), isFound(song.id, found.canciones)))
            .orderBy(songRank, ...foundFirst(song.id, found.canciones), sql`${song.releaseDate} desc nulls last`, song.id)
            .limit(limit),
        findAlbums(ne(album.type, 'single')),
        onlySongs ? [] : findAlbums(and(eq(album.type, 'single'), hasNoSong)),
        db
            .select({ id: artist.id, name: artist.name, imageUrl: artistPicture, rank: artistRank, isOutdated })
            .from(artist)
            .where(or(hasWords(artistName, words), isFound(artist.id, found.artistas)))
            .orderBy(artistRank, ...foundFirst(artist.id, found.artistas), sql`${artist.pictureUrl} is null`, artist.name, artist.id)
            .limit(limit),
    ]);

    // "yesterday beatles": el título entero y, lo que sobra, del artista
    const isWithArtist = (row: { name: string; artist: string; rank: number }) => {
        const title = toWords(row.name);
        const rest = words.filter((word) => !title.includes(word));
        const by = toWords(row.artist);
        return row.rank === 1 && rest.length > 0 && rest.every((word) => by.includes(word));
    };
    const songHits = [
        ...sortFound(songs, found.canciones).map((row) => ({ ...row, card: 'cancion' as const })),
        ...singles.map((row) => ({ ...row, card: 'single' as const })),
    ];
    // A igualdad de coincidencia, primero las canciones
    songHits.sort((a, b) => a.rank - b.rank);
    return {
        isIncomplete: artists.some((row) => row.rank === 0 && row.isOutdated),
        isExact: artists.some((row) => row.rank === 0) || songs.some(isWithArtist),
        hits: {
            canciones: songHits.slice(0, limit).map((row) => ({
                id: row.id, key: `${row.card}-${row.id}`, type: 'canciones', card: row.card, title: row.name, sub: row.artist,
                imageUrl: toCoverUrl(row.imageUrl), href: row.card === 'single' ? `/album/${row.id}` : `/song/${row.id}`,
            })),
            albumes: sortFound(albums, found.albumes).map((row) => ({
                id: row.id, key: `album-${row.id}`, type: 'albumes', card: row.type, title: row.name, sub: row.artist,
                imageUrl: toCoverUrl(row.imageUrl), href: `/album/${row.id}`,
            })),
            artistas: sortFound(artists, found.artistas).map((row) => ({
                id: row.id, key: `artista-${row.id}`, type: 'artistas', title: row.name, sub: 'Artista',
                imageUrl: toArtistPictureUrl(row.imageUrl), href: `/artist/${row.id}`,
            })),
        },
    };
}

const IMPORTERS: Record<MusicType, (words: string[]) => Promise<string[]>> = {
    artistas: async (words) => saveFoundArtists(await searchArtists(words)),
    albumes: async (words) => saveFoundAlbums(await searchAlbums(words)),
    canciones: async (words) => saveFoundSongs(await searchSongs(words)),
};

// La misma búsqueda no se vuelve a hacer fuera en una semana. Si falla no se guarda, así que se puede repetir.
// unstable_cache y no 'use cache': esta se conserva entre copias de la web y al volver a desplegar
const importFound = unstable_cache(
    (type: MusicType, words: string) => IMPORTERS[type](words.split(' ')),
    ['musicbrainz-search'],
    { revalidate: 7 * 24 * 60 * 60 },
);

/** Lo que se hace esperar a quien busca. Después sigue por detrás: al volver a buscar ya estará */
const MAX_WAIT_MS = 12_000;

/** Artistas con el mismo nombre que se completan en una búsqueda */
const MAX_COMPLETED = 2;
const completing = new Map<string, Promise<void>>();

/** Las que están en marcha: al cambiar de pestaña no se empieza otra vez */
const running = new Map<string, Promise<string[]>>();

function importOnce(type: MusicType, words: string): Promise<string[]> {
    const key = `${type}:${words}`;
    const current = running.get(key);
    if (current) return current;
    const task = importFound(type, words).finally(() => running.delete(key));
    running.set(key, task);
    return task;
}

/** Uno que solo estaba en iTunes: se mira si ya está en MusicBrainz, y entonces se trae también lo de allí */
async function completeItunesOnly(id: string, rawQuery: string): Promise<void> {
    await completeArtist({ id, mbid: null, albumsSyncedAt: null });
    await importOnce('artistas', toWords(rawQuery).slice(0, MAX_WORDS).join(' '));
    const [target] = await db.select({ mbid: artist.mbid }).from(artist).where(eq(artist.id, id));
    if (target?.mbid) await syncArtistAlbums([{ id, mbid: target.mbid }]);
}

/** Trae la discografía de los artistas que se llaman justo como lo buscado */
async function completeSearched(rawQuery: string, from: Headers): Promise<void> {
    const query = fold(rawQuery.trim()).replace(/\s+/g, ' ');
    const targets = await db
        .select({ id: artist.id, mbid: artist.mbid, albumsSyncedAt: artist.albumsSyncedAt })
        .from(artist)
        .where(and(sql`${foldedText(artist.name)} = ${query}`, isOutdated))
        // Con el mismo nombre, primero el que nunca se ha completado
        .orderBy(sql`${artist.itunesSyncedAt} asc nulls first`, artist.id)
        .limit(MAX_COMPLETED);
    // Cuenta con las páginas de artista y de disco (src/lib/api.ts)
    if (targets.length > 0 && !(await canConnectionDo('catalogLoad', from))) throw new BusyError('Demasiados artistas sin completar');
    for (const target of targets) {
        const task = completing.get(target.id) ?? (target.mbid ? completeArtist(target) : completeItunesOnly(target.id, rawQuery)).finally(() => completing.delete(target.id));
        completing.set(target.id, task);
        await task;
    }
}

/** Busca fuera (types: qué se busca en MusicBrainz), completa al artista buscado y guarda todo. isComplete: false si alguna parte no ha contestado a tiempo o si se busca demasiado.
 *  Sin sesión (userId null) se cuenta por conexión */
export async function importMusic(query: string, userId: string | null, types: MusicType[] = ['artistas', 'albumes', 'canciones']): Promise<{ found: FoundIds; isComplete: boolean }> {
    const found: FoundIds = { canciones: [], albumes: [], artistas: [] };
    const words = toWords(query).slice(0, MAX_WORDS).join(' ');
    if (!words) return { found, isComplete: true };
    const isAllowed = await (userId ? canUserDo('musicSearch', userId) : canConnectionDo('musicSearch'));
    if (!isAllowed) return { found, isComplete: false };
    const from = await headers();
    let isComplete = true;
    const tooLate = sleep(MAX_WAIT_MS).then((): never => {
        throw new BusyError('Tarda demasiado');
    });
    tooLate.catch(() => {});
    const waitFor = async <T>(task: Promise<T>): Promise<T | undefined> => {
        after(() => task.catch(() => {}));
        try {
            return await Promise.race([task, tooLate]);
        } catch (error) {
            isComplete = false;
            if (!(error instanceof BusyError)) console.error('Ha fallado la búsqueda de música', error);
        }
    };
    await Promise.all(types.map(async (type) => {
        found[type] = (await waitFor(importOnce(type, words))) ?? [];
    }));
    // Después: el artista puede acabar de llegar
    await waitFor(completeSearched(query, from));
    return { found, isComplete };
}
