// iTunes: los discos y canciones que faltan en MusicBrainz. Solo los datos: sus portadas únicamente se pueden usar
// para promocionar su tienda. Admite unas 20 peticiones por minuto. Solo para el servidor.
import 'server-only';
import { sql } from 'drizzle-orm';
import { db } from '@/db';
import { apiFetch, BusyError } from './http';
import { toWords } from '@/utils/fold';
import { cleanTitle, titleKey } from './titles';

const API = 'https://itunes.apple.com';
const COUNTRY = 'ES';
const TIMEOUT_MS = 6000;
const MAX_RESULTS = '200';
/** Lo que se reserva por petición. Se pueden gastar varias seguidas, pero a la larga no se pasa de 15 por minuto */
const SLOT_MS = 4000;
/** Con más gastado que esto no se pregunta. Abrir un disco puede apurar más que completar un artista */
const MAX_AHEAD_MS = { artist: 17_000, album: 34_000 };

export class ItunesBusyError extends BusyError {
    name = 'ItunesBusyError';
}

/** Aparta sitio para esas peticiones, o lanza un error si no lo hay */
async function reserve(requests: number, maxAheadMs: number): Promise<void> {
    const cost = requests * SLOT_MS;
    const { rows } = await db.execute(sql`
        insert into api_slot (name, next_at) values ('itunes', now() + ${cost} * interval '1 ms')
        on conflict (name) do update
            set next_at = greatest(api_slot.next_at, now()) + ${cost} * interval '1 ms'
            where api_slot.next_at < now() + ${maxAheadMs} * interval '1 ms'
        returning name
    `);
    if (rows.length === 0) throw new ItunesBusyError('Demasiadas peticiones a iTunes');
}

interface ApiItem {
    wrapperType: string;
    kind?: string;
    artistId: number;
    artistName: string;
    collectionId?: number;
    collectionName?: string;
    /** Solo si el disco no es del mismo artista que la canción (un recopilatorio) */
    collectionArtistId?: number;
    trackId?: number;
    trackName?: string;
    trackTimeMillis?: number;
    releaseDate?: string;
}

async function get(path: 'search' | 'lookup', params: Record<string, string>): Promise<ApiItem[]> {
    let response: Response;
    try {
        response = await apiFetch(`${API}/${path}?${new URLSearchParams({ ...params, country: COUNTRY })}`, {}, TIMEOUT_MS);
    } catch (error) {
        throw new ItunesBusyError(`iTunes no contesta (${(error as Error).message})`);
    }
    // Al pasarse del límite contesta 403
    if (response.status === 403 || response.status === 429 || response.status >= 500) throw new ItunesBusyError(`iTunes ha contestado ${response.status}`);
    if (!response.ok) throw new Error(`iTunes ha contestado ${response.status}`);
    return ((await response.json()) as { results: ApiItem[] }).results;
}

export interface ItunesAlbum {
    itunesId: string;
    /** Los nombres de todos sus artistas; null si no se sabe */
    credit: string | null;
    name: string;
    type: 'album' | 'ep' | 'single';
    releaseDate: string | null;
}

export interface ItunesSong {
    itunesId: string;
    name: string;
    durationMs: number | null;
    /** El disco en el que está */
    albumItunesId: string;
    credit: string;
}

/** Lo que hace con otro artista, que es el principal */
type ItunesGuest<T> = T & { mainItunesId: string };

export interface ItunesCatalog {
    itunesId: string;
    albums: ItunesAlbum[];
    songs: ItunesSong[];
    guestAlbums: ItunesGuest<ItunesAlbum>[];
    /** release: su disco, si es del artista principal */
    guestSongs: ItunesGuest<ItunesSong & { release: ItunesAlbum | null }>[];
    /** El nombre de esos otros artistas, por su id */
    mains: Map<string, string>;
}

const LIVE = /[([-][^)\]]*\b(?:live|en vivo|en directo|ao vivo|karaoke|instrumental|sped up|slowed|acapella)\b/i;
const NOT_AN_ALBUM = /\b(?:remixes|unplugged|en vivo|en directo|en concierto|greatest hits|grandes [eé]xitos|the best of|lo mejor de|live (?:at|in|from))\b/i;

const FEAT = /[([](?:feat|ft)\.?\s([^)\]]*)[)\]]/i;

/** iTunes pone a unos en el artista y a otros en el título: "Tommy Blanco" + "papá (feat. FANTA ROSARIO)" */
function creditOf(artistName: string, title: string): string {
    const guests = FEAT.exec(title)?.[1].trim();
    return guests ? `${artistName} feat. ${guests}` : artistName;
}

export const isNamedIn = (credit: string, name: string) => ` ${toWords(credit).join(' ')} `.includes(` ${toWords(name).join(' ')} `);

/** Al final del nombre, aunque a veces con un paréntesis detrás: "COMBI CHINA - Single (On The Radar)" */
const TYPE_SUFFIX = / - (Single|EP)(?=\s*(?:[([].*)?$)/i;

function toAlbum(item: ApiItem): ItunesAlbum | null {
    const raw = item.collectionName ?? '';
    const suffix = TYPE_SUFFIX.exec(raw);
    const type = suffix ? (suffix[1].toLowerCase() as 'single' | 'ep') : 'album';
    const name = cleanTitle(raw.replace(TYPE_SUFFIX, ''));
    // Como con MusicBrainz: ni directos ni recopilatorios. Aquí solo se sabe por el nombre
    if (!item.collectionId || !name || LIVE.test(name) || (type !== 'single' && NOT_AN_ALBUM.test(name))) return null;
    return { itunesId: String(item.collectionId), credit: item.wrapperType === 'collection' ? creditOf(item.artistName, raw) : null, name, type, releaseDate: /^\d{4}-\d{2}-\d{2}/.exec(item.releaseDate ?? '')?.[0] ?? null };
}

const toSong = (item: ApiItem): ItunesSong[] => (
    item.kind === 'song' && item.trackId && item.trackName && item.collectionId
        ? [{
            itunesId: String(item.trackId),
            name: cleanTitle(item.trackName),
            durationMs: item.trackTimeMillis ?? null,
            albumItunesId: String(item.collectionId),
            credit: creditOf(item.artistName, item.trackName),
        }]
        : []
);

/** Artistas con el mismo nombre que se miran para saber cuál es */
const MAX_NAMESAKES = 3;

/**
 * Lo que tiene un artista. Si no se sabe su id de iTunes, lo de todos los que se llaman así: quien llama decide cuál es.
 * Con varios no se sabe de quién es cada colaboración, así que no salen: hay que volver a pedirlo con el id
 */
export async function fetchItunesCatalogs(artist: { name: string; itunesId: string | null }, isFollowUp = false): Promise<ItunesCatalog[]> {
    // La última es la de los nombres de los otros artistas
    await reserve(artist.itunesId ? 3 : 4, isFollowUp ? MAX_AHEAD_MS.album : MAX_AHEAD_MS.artist);
    let ids = artist.itunesId ? [artist.itunesId] : [];
    if (ids.length === 0) {
        const found = await get('search', { term: artist.name, entity: 'musicArtist', limit: '10' });
        ids = found.filter((a) => titleKey(a.artistName) === titleKey(artist.name)).slice(0, MAX_NAMESAKES).map((a) => String(a.artistId));
        if (ids.length === 0) return [];
    }
    const id = ids.join(',');
    const [collections, tracks] = await Promise.all([
        get('lookup', { id, entity: 'album', limit: MAX_RESULTS }),
        get('lookup', { id, entity: 'song', limit: MAX_RESULTS }),
    ]);
    // Tiene que salir su nombre: iTunes también le pone en canciones que solo ha escrito
    const isGuest = (item: ApiItem, title = '') => ids.length === 1 && String(item.artistId) !== ids[0] && isNamedIn(creditOf(item.artistName, title), artist.name);
    const guestAlbums = collections
        .filter((c) => c.wrapperType === 'collection' && isGuest(c, c.collectionName))
        .flatMap((c) => { const found = toAlbum(c); return found ? [{ ...found, mainItunesId: String(c.artistId) }] : []; });
    const guestSongs = tracks
        .filter((t) => isGuest(t, t.trackName) && !LIVE.test(t.trackName ?? '') && !/\[mixed\]/i.test(t.trackName ?? ''))
        .flatMap((t) => toSong(t).map((s) => ({
            ...s,
            mainItunesId: String(t.artistId),
            release: t.collectionArtistId && t.collectionArtistId !== t.artistId ? null : toAlbum(t),
        })));
    // En artistName van todos juntos: el nombre del principal hay que pedirlo aparte
    const mainIds = [...new Set([...guestAlbums, ...guestSongs].map((item) => item.mainItunesId))];
    const mains = new Map(
        (mainIds.length > 0 ? await get('lookup', { id: mainIds.join(',') }) : [])
            .filter((item) => item.wrapperType === 'artist')
            .map((item) => [String(item.artistId), item.artistName]),
    );
    return ids.map((itunesId) => {
        const isOwn = (item: ApiItem) => String(item.artistId) === itunesId;
        return {
            itunesId,
            albums: collections.filter((c) => c.wrapperType === 'collection' && isOwn(c)).flatMap((c) => toAlbum(c) ?? []),
            songs: tracks.filter(isOwn).flatMap(toSong),
            guestAlbums,
            guestSongs,
            mains,
        };
    });
}

/** Las canciones de un disco, en orden */
export async function fetchItunesAlbumSongs(itunesId: string): Promise<ItunesSong[]> {
    await reserve(1, MAX_AHEAD_MS.album);
    return (await get('lookup', { id: itunesId, entity: 'song', limit: MAX_RESULTS })).flatMap(toSong);
}
