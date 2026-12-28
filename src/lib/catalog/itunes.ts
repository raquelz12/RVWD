// iTunes: los discos y canciones que faltan en MusicBrainz. Solo los datos: sus portadas únicamente se pueden usar
// para promocionar su tienda. Admite unas 20 peticiones por minuto. Solo para el servidor.
import 'server-only';
import { sql } from 'drizzle-orm';
import { db } from '@/db';
import { apiFetch, BusyError } from './http';
import { cleanTitle, titleKey } from './titles';

const API = 'https://itunes.apple.com';
const COUNTRY = 'ES';
const TIMEOUT_MS = 6000;
const MAX_RESULTS = '200';
/** Lo que se reserva por petición. Se pueden gastar varias seguidas, pero a la larga no se pasa de 15 por minuto */
const SLOT_MS = 4000;
/** Con más gastado que esto no se pregunta. Abrir un disco puede apurar más que completar un artista */
const MAX_AHEAD_MS = { artist: 13_000, album: 24_000 };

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
}

export interface ItunesCatalog {
    itunesId: string;
    albums: ItunesAlbum[];
    songs: ItunesSong[];
}

const LIVE = /[([-][^)\]]*\b(?:live|en vivo|en directo|ao vivo|karaoke|instrumental|sped up|slowed|acapella)\b/i;
const NOT_AN_ALBUM = /\b(?:remixes|unplugged|en vivo|en directo|en concierto|greatest hits|grandes [eé]xitos|the best of|lo mejor de|live (?:at|in|from))\b/i;

function toAlbum(item: ApiItem): ItunesAlbum | null {
    const raw = item.collectionName ?? '';
    const suffix = / - (Single|EP)$/i.exec(raw);
    const type = suffix ? (suffix[1].toLowerCase() as 'single' | 'ep') : 'album';
    const name = cleanTitle(suffix ? raw.slice(0, suffix.index) : raw);
    // Como con MusicBrainz: ni directos ni recopilatorios. Aquí solo se sabe por el nombre
    if (!item.collectionId || !name || LIVE.test(name) || (type !== 'single' && NOT_AN_ALBUM.test(name))) return null;
    return { itunesId: String(item.collectionId), name, type, releaseDate: /^\d{4}-\d{2}-\d{2}/.exec(item.releaseDate ?? '')?.[0] ?? null };
}

const toSongs = (items: ApiItem[]): ItunesSong[] => items.flatMap((item) => (
    item.kind === 'song' && item.trackId && item.trackName && item.collectionId
        ? [{
            itunesId: String(item.trackId),
            name: cleanTitle(item.trackName),
            durationMs: item.trackTimeMillis ?? null,
            albumItunesId: String(item.collectionId),
        }]
        : []
));

/** Artistas con el mismo nombre que se miran para saber cuál es */
const MAX_NAMESAKES = 3;

/**
 * Lo que tiene como artista principal. Si no se sabe su id de iTunes, lo de todos los que se llaman así:
 * quien llama decide cuál es
 */
export async function fetchItunesCatalogs(artist: { name: string; itunesId: string | null }): Promise<ItunesCatalog[]> {
    await reserve(artist.itunesId ? 2 : 3, MAX_AHEAD_MS.artist);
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
    return ids.map((itunesId) => {
        const isOwn = (item: ApiItem) => String(item.artistId) === itunesId;
        return {
            itunesId,
            albums: collections.filter((c) => c.wrapperType === 'collection' && isOwn(c)).flatMap((c) => toAlbum(c) ?? []),
            songs: toSongs(tracks.filter(isOwn)),
        };
    });
}

/** Las canciones de un disco, en orden */
export async function fetchItunesAlbumSongs(itunesId: string): Promise<ItunesSong[]> {
    await reserve(1, MAX_AHEAD_MS.album);
    return toSongs(await get('lookup', { id: itunesId, entity: 'song', limit: MAX_RESULTS }));
}
