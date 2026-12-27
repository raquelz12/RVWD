// Buscador de música. Primero lo que ya tenemos (al momento) y, en /search, también MusicBrainz:
// lo que encuentra se guarda en el catálogo. Solo para el servidor.
import 'server-only';
import { unstable_cache } from 'next/cache';
import { after } from 'next/server';
import { and, desc, eq, inArray, or, sql, type SQL } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import { db } from '@/db';
import { album, artist, song } from '@/db/schema';
import type { SearchHit } from '@/app/lib/search';
import { fold, toWords } from '@/utils/fold';
import { foldedText } from '../foldedText';
import { canConnectionDo, canUserDo } from '../rateLimit';
import { artistPicture, toArtistPictureUrl } from './artistPicture';
import { toCoverUrl } from './coverUrl';
import { sleep } from './http';
import { MusicBrainzBusyError, searchAlbums, searchArtists, searchSongs } from './musicbrainz';
import { saveFoundAlbums, saveFoundArtists, saveFoundSongs } from './store';
import { isUniqueAlbum } from './uniqueAlbum';

export type MusicType = 'canciones' | 'albumes' | 'artistas';
type FoundIds = Record<MusicType, string[]>;

export interface MusicResults {
    hits: Record<MusicType, SearchHit[]>;
    /** Está justo lo buscado (el artista, o la canción con su artista): no hace falta preguntar fuera */
    isExact: boolean;
}

const NOTHING: FoundIds = { canciones: [], albumes: [], artistas: [] };

const MAX_WORDS = 8;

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

/** Busca en nuestro catálogo. found: lo que acaba de llegar de fuera, que sale aunque el nombre no coincida (un alias) */
export async function searchMusic(rawQuery: string, limit: number, found: FoundIds = NOTHING): Promise<MusicResults> {
    const query = fold(rawQuery.trim()).replace(/\s+/g, ' ');
    const words = toWords(query).slice(0, MAX_WORDS);
    if (words.length === 0) return { hits: { canciones: [], albumes: [], artistas: [] }, isExact: false };

    const artistName = foldedText(artist.name);
    const albumName = foldedText(album.name);
    const songName = foldedText(song.name);
    const artistRank = rankOf(artistName, query);
    const albumRank = rankOf(albumName, query);
    const songRank = rankOf(songName, query);

    const [songs, albums, artists] = await Promise.all([
        db
            .select({ id: song.id, name: song.name, artist: artist.name, imageUrl: album.coverUrl, rank: songRank })
            .from(song)
            .innerJoin(artist, eq(artist.id, song.artistId))
            .leftJoin(album, eq(album.id, song.albumId))
            .where(or(hasWords(sql`(${songName} || ' ' || ${artistName})`, words), isFound(song.id, found.canciones)))
            .orderBy(songRank, ...foundFirst(song.id, found.canciones), sql`${song.releaseDate} desc nulls last`, song.id)
            .limit(limit),
        db
            .select({ id: album.id, name: album.name, type: album.type, artist: artist.name, imageUrl: album.coverUrl, rank: albumRank })
            .from(album)
            .innerJoin(artist, eq(artist.id, album.artistId))
            .where(and(or(hasWords(sql`(${albumName} || ' ' || ${artistName})`, words), isFound(album.id, found.albumes)), isUniqueAlbum))
            // Los singles, detrás de los discos
            .orderBy(albumRank, ...foundFirst(album.id, found.albumes), sql`${album.type} = 'single'`, sql`${album.releaseDate} desc nulls last`, album.id)
            .limit(limit),
        db
            .select({ id: artist.id, name: artist.name, imageUrl: artistPicture, rank: artistRank })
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
    return {
        isExact: artists.some((row) => row.rank === 0) || songs.some(isWithArtist),
        hits: {
            canciones: sortFound(songs, found.canciones).map((row) => ({
                id: row.id, key: `cancion-${row.id}`, type: 'canciones', card: 'cancion', title: row.name, sub: row.artist,
                imageUrl: toCoverUrl(row.imageUrl), href: `/song/${row.id}`,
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

/** Busca en MusicBrainz y guarda lo que encuentra. isComplete: false si alguna parte no ha contestado a tiempo o si se busca demasiado.
 *  Sin sesión (userId null) se cuenta por conexión */
export async function importFromMusicBrainz(query: string, userId: string | null, types: MusicType[] = ['canciones', 'albumes', 'artistas']): Promise<{ found: FoundIds; isComplete: boolean }> {
    const found: FoundIds = { canciones: [], albumes: [], artistas: [] };
    const words = toWords(query).slice(0, MAX_WORDS).join(' ');
    if (!words) return { found, isComplete: true };
    const isAllowed = await (userId ? canUserDo('musicSearch', userId) : canConnectionDo('musicSearch'));
    if (!isAllowed) return { found, isComplete: false };
    let isComplete = true;
    const tooLate = sleep(MAX_WAIT_MS).then((): never => {
        throw new MusicBrainzBusyError('Tarda demasiado');
    });
    tooLate.catch(() => {});
    await Promise.all(types.map(async (type) => {
        try {
            const task = importOnce(type, words);
            after(() => task.catch(() => {}));
            found[type] = await Promise.race([task, tooLate]);
        } catch (error) {
            isComplete = false;
            if (!(error instanceof MusicBrainzBusyError)) console.error('Ha fallado la búsqueda en MusicBrainz', error);
        }
    }));
    return { found, isComplete };
}
