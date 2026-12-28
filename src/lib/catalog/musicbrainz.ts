// MusicBrainz: artistas, discos y canciones. Admite 1 petición por segundo para toda la web y a menudo
// contesta 503 (saturado): cada petición pide turno en la base de datos y se reintenta. Solo para el servidor.
import 'server-only';
import { sql } from 'drizzle-orm';
import { db } from '@/db';
import { fold, toWords } from '@/utils/fold';
import { apiFetch, assertMbids, BusyError, sleep } from './http';

const API = 'https://musicbrainz.org/ws/2';
/** Un poco más de 1 segundo, por si las peticiones no tardan todas lo mismo en llegar */
const SLOT_MS = 1100;
/** Con más cola que esta no se espera: es mejor decir que está ocupado */
const MAX_QUEUE_MS = 8000;
/** Con sus servidores saturados deja pasar más o menos 1 de cada 3 (visto en diciembre de 2026) */
const ATTEMPTS = 10;
/** Buscando hay alguien esperando: se insiste menos y, si una petición se atasca, se repite antes */
const SEARCH_LIMITS = { attempts: 6, timeoutMs: 4000 };
const PAGE_SIZE = 100;

/** MusicBrainz no contesta o hay demasiada cola. Se puede volver a intentar más tarde */
export class MusicBrainzBusyError extends BusyError {
    name = 'MusicBrainzBusyError';
}

/** Reserva el siguiente turno libre y espera a que llegue */
async function waitForSlot(): Promise<void> {
    const { rows } = await db.execute<{ wait: string }>(sql`
        insert into api_slot (name, next_at) values ('musicbrainz', now() + ${SLOT_MS} * interval '1 ms')
        on conflict (name) do update
            set next_at = greatest(api_slot.next_at, now()) + ${SLOT_MS} * interval '1 ms'
            where api_slot.next_at < now() + ${MAX_QUEUE_MS} * interval '1 ms'
        returning extract(epoch from next_at - now()) * 1000 - ${SLOT_MS} as wait
    `);
    if (rows.length === 0) throw new MusicBrainzBusyError('Hay demasiadas peticiones en cola');
    await sleep(Math.max(0, Number(rows[0].wait)));
}

async function get<T>(path: string, params: Record<string, string>, limits: { attempts: number; timeoutMs?: number } = { attempts: ATTEMPTS }): Promise<T> {
    const url = `${API}/${path}?${new URLSearchParams({ ...params, fmt: 'json' })}`;
    for (let attempt = 1; ; attempt += 1) {
        await waitForSlot();
        let reason: string;
        // Lo que pide esperar antes de repetir (Retry-After, en segundos)
        let retryAfter = 1;
        try {
            const response = await apiFetch(url, {}, limits.timeoutMs);
            if (response.ok) return (await response.json()) as T;
            // Los demás errores son de la propia petición: repetirla no sirve
            if (response.status < 500 && response.status !== 429) throw new Error(`MusicBrainz ha contestado ${response.status} a ${url}`);
            reason = String(response.status);
            retryAfter = Math.min(Number(response.headers.get('retry-after')) || 1, 5);
        } catch (error) {
            const isNetwork = error instanceof TypeError || (error as Error).name === 'TimeoutError';
            if (!isNetwork) throw error;
            reason = (error as Error).message;
        }
        if (attempt >= limits.attempts) throw new MusicBrainzBusyError(`MusicBrainz no contesta (${reason})`);
        await sleep(retryAfter * 1000);
    }
}

// ---------- Lo que devuelve (solo lo que se usa) ----------

interface ApiArtist {
    id: string;
    name: string;
    disambiguation?: string;
}

type ApiCredit = { artist: ApiArtist; joinphrase?: string }[];

interface ApiReleaseGroup {
    id: string;
    title: string;
    'primary-type'?: string;
    'secondary-types'?: string[];
    'first-release-date'?: string;
    'artist-credit': ApiCredit;
}

interface ApiRelease {
    date?: string;
    country?: string | null;
    media: {
        format: string | null;
        tracks?: { recording: { id: string; title: string; length: number | null; video?: boolean; 'artist-credit': ApiCredit } }[];
    }[];
}

// ---------- Lo que usa la web ----------

export interface MbArtist {
    mbid: string;
    name: string;
    disambiguation: string | null;
}

/** Los artistas de un disco o una canción */
interface MbCredit {
    /** El principal */
    artist: MbArtist;
    guests: MbArtist[];
    /** Los nombres de todos; null si solo hay uno */
    credit: string | null;
}

export interface MbAlbum extends MbCredit {
    mbid: string;
    name: string;
    type: 'album' | 'ep' | 'single';
    releaseDate: string | null;
}

export interface MbSong extends MbCredit {
    mbid: string;
    name: string;
    durationMs: number | null;
}

const toArtist = (a: ApiArtist): MbArtist => ({ mbid: a.id, name: a.name, disambiguation: a.disambiguation || null });

/** "Varios artistas" no es un artista */
const VARIOUS_ARTISTS = '89ad4ac3-39f7-470e-963a-56509c546377';

function toCredit(credit: ApiCredit): MbCredit {
    const [main, ...others] = credit;
    const guests = new Map(others.map((c) => [c.artist.id, toArtist(c.artist)]));
    guests.delete(main.artist.id);
    guests.delete(VARIOUS_ARTISTS);
    return {
        artist: toArtist(main.artist),
        guests: [...guests.values()],
        // Con el nombre del artista y no con el que usara en ese disco: así se le puede enlazar
        credit: others.length > 0 ? credit.map((c) => c.artist.name + (c.joinphrase ?? '')).join('').trim() : null,
    };
}

/** "2017" → "2017-01-01" (la base de datos guarda días enteros) */
function toDay(date: string | undefined): string | null {
    const match = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?$/.exec(date ?? '');
    return match ? `${match[1]}-${match[2] ?? '01'}-${match[3] ?? '01'}` : null;
}

/** Datos de esos artistas (hasta 100). Los que no encuentra no salen */
export async function fetchArtists(mbids: string[]): Promise<MbArtist[]> {
    if (mbids.length === 0) return [];
    assertMbids(mbids);
    const { artists } = await get<{ artists: ApiArtist[] }>('artist', {
        query: `arid:(${mbids.join(' OR ')})`,
        limit: String(PAGE_SIZE),
    });
    return artists.map(toArtist);
}

/** Recopilatorios, directos, remixes... no salen en la página del artista. Una mixtape o una banda sonora sí */
const ALLOWED_SECONDARY = new Set(['Mixtape/Street', 'Soundtrack']);
const EXCLUDED_SECONDARY = ['compilation', 'live', 'remix', 'demo', 'interview', 'audiobook', 'spokenword', 'dj-mix'];

const ALBUM_TYPES: Record<string, MbAlbum['type']> = { Album: 'album', EP: 'ep', Single: 'single' };

/** Los álbumes, EPs y singles de esos artistas, también los que hacen con otro que es el principal */
export async function fetchAlbums(artistMbids: string[]): Promise<MbAlbum[]> {
    if (artistMbids.length === 0) return [];
    assertMbids(artistMbids);
    const excluded = EXCLUDED_SECONDARY.map((type) => `"${type}"`).join(' OR ');
    const query = `arid:(${artistMbids.join(' OR ')}) AND primarytype:(album OR ep OR single) AND status:official AND NOT secondarytype:(${excluded})`;
    const found = new Map<string, MbAlbum>();
    for (let offset = 0, count = 1; offset < count; offset += PAGE_SIZE) {
        const page = await get<{ count: number; 'release-groups': ApiReleaseGroup[] }>('release-group', {
            query,
            limit: String(PAGE_SIZE),
            offset: String(offset),
        });
        count = page.count;
        for (const group of page['release-groups']) {
            const type = ALBUM_TYPES[group['primary-type'] ?? ''];
            const main = group['artist-credit'][0]?.artist;
            if (!type || !main || main.id === VARIOUS_ARTISTS) continue;
            if (group['secondary-types']?.some((secondary) => !ALLOWED_SECONDARY.has(secondary))) continue;
            found.set(group.id, {
                mbid: group.id,
                name: group.title,
                type,
                releaseDate: toDay(group['first-release-date']),
                ...toCredit(group['artist-credit']),
            });
        }
    }
    return [...found.values()];
}

const VIDEO_FORMATS = /dvd|blu-ray|vhs|video/i;
/** Entre ediciones del mismo día: la mundial, la europea o la española */
const PREFERRED_COUNTRIES = ['XW', 'XE', 'ES'];

export interface MbTrackList {
    songs: MbSong[];
    /** Solo hay ediciones provisionales: todavía no se conoce la lista */
    isProvisional: boolean;
    /** La de la edición elegida, si las anteriores eran provisionales: la del disco sería la de esas. Si no, null */
    releaseDate: string | null;
}

/** "XX XXXX", "???", "TBA"... Lo que se escribe cuando aún no se sabe el título */
const PLACEHOLDER_TITLE = /^(?:[\sx?._*-]*[x?*][\sx?._*-]*|tb[ac]|tbd|\[?unknown\]?)$/i;
const PLACEHOLDER_MAX_MS = 10_000;

/** Una edición creada antes de saberse las canciones: más de la mitad no tienen título de verdad */
function isProvisional(release: ApiRelease): boolean {
    const tracks = release.media.flatMap((medium) => medium.tracks ?? []);
    const placeholders = tracks.filter(({ recording }) => PLACEHOLDER_TITLE.test(recording.title.trim()));
    // Un single sí se puede llamar "XXX": con una sola canción tiene que ser además cortísima
    if (tracks.length === 1) return placeholders.length === 1 && (tracks[0].recording.length ?? Infinity) < PLACEHOLDER_MAX_MS;
    return placeholders.length > tracks.length / 2;
}

/** Las canciones de un disco, en orden. De todas sus ediciones se coge la primera que salió, sin los extras de las de lujo */
export async function fetchAlbumSongs(albumMbid: string): Promise<MbTrackList> {
    assertMbids([albumMbid]);
    const { releases } = await get<{ releases: ApiRelease[] }>('release', {
        'release-group': albumMbid,
        status: 'official',
        inc: 'recordings artist-credits',
        limit: String(PAGE_SIZE),
    });
    const audio = releases.filter((r) => r.media.some((m) => m.tracks?.length && !VIDEO_FORMATS.test(m.format ?? '')));
    const rank = (r: ApiRelease) => {
        const index = PREFERRED_COUNTRIES.indexOf(r.country ?? '');
        return index === -1 ? PREFERRED_COUNTRIES.length : index;
    };
    // Una fecha incompleta ("2017") va detrás de las de ese año, y sin fecha, al final
    const sortDate = (r: ApiRelease) => (r.date || '9999').padEnd(10, '~');
    audio.sort((a, b) => (sortDate(a) < sortDate(b) ? -1 : sortDate(a) > sortDate(b) ? 1 : rank(a) - rank(b)));

    const chosen = audio.find((r) => !isProvisional(r));
    const songs = new Map<string, MbSong>();
    for (const medium of chosen?.media ?? []) {
        if (VIDEO_FORMATS.test(medium.format ?? '')) continue;
        for (const { recording } of medium.tracks ?? []) {
            const main = recording['artist-credit'][0]?.artist;
            if (!main || recording.video || songs.has(recording.id)) continue;
            songs.set(recording.id, { mbid: recording.id, name: recording.title, durationMs: recording.length, ...toCredit(recording['artist-credit']) });
        }
    }
    return {
        songs: [...songs.values()],
        isProvisional: audio.length > 0 && !chosen,
        releaseDate: chosen && chosen !== audio[0] ? toDay(chosen.date) : null,
    };
}

// ---------- Búsqueda ----------

/** Resultados que se guardan de cada búsqueda: más llenarían el catálogo de cosas que nadie busca */
const MAX_FOUND = 10;
const MAX_FOUND_ARTISTS = 3;
interface ApiFoundRelease {
    date?: string;
    status?: string;
    'artist-credit'?: ApiCredit;
    'release-group'?: Pick<ApiReleaseGroup, 'id' | 'title' | 'primary-type' | 'secondary-types'>;
}

interface ApiFoundRecording {
    id: string;
    title: string;
    length?: number | null;
    'artist-credit': ApiCredit;
    releases?: ApiFoundRelease[];
}

/** Una canción encontrada, con el disco en el que se enseña */
export type MbFoundSong = MbSong & { album: MbAlbum };

/** Cada palabra tiene que estar en alguno de esos campos. Las palabras llegan sin signos (toWords), así que no hay que escaparlas */
const inFields = (words: string[], ...fields: string[]) =>
    words.map((word) => `(${fields.map((field) => `${field}:"${word}"`).join(' OR ')})`).join(' AND ');

const isAllowedType = (group: { 'primary-type'?: string; 'secondary-types'?: string[] }) =>
    (group['primary-type'] ?? '') in ALBUM_TYPES && !group['secondary-types']?.some((type) => !ALLOWED_SECONDARY.has(type));

/**
 * Primero los títulos que no dicen nada más que lo buscado: con "beatles yesterday" va delante "Yesterday" y no
 * "Homenaje a los Beatles: Yesterday". Después, por número de ediciones: es lo más conocido
 */
function byRelevance<T>(items: T[], words: string[], title: (item: T) => string, editions: (item: T) => number): T[] {
    const matches = (item: T) => Number(toWords(title(item)).every((word) => words.includes(word)));
    return items.sort((a, b) => matches(b) - matches(a) || editions(b) - editions(a));
}

/** Los que se llaman así o tienen ese alias */
export async function searchArtists(words: string[]): Promise<MbArtist[]> {
    const { artists } = await get<{ artists: (ApiArtist & { score: number })[] }>(
        'artist',
        { query: inFields(words, 'artist', 'alias'), limit: '10' },
        SEARCH_LIMITS,
    );
    return artists.filter((a) => a.score >= 85 && a.id !== VARIOUS_ARTISTS).slice(0, MAX_FOUND_ARTISTS).map(toArtist);
}

/** Álbumes y EPs. Los singles llegan con las canciones */
export async function searchAlbums(words: string[]): Promise<MbAlbum[]> {
    const page = await get<{ 'release-groups': (ApiReleaseGroup & { count?: number })[] }>(
        'release-group',
        {
            query: `${inFields(words, 'releasegroup', 'artist')} AND primarytype:(album OR ep) AND status:official`,
            limit: String(PAGE_SIZE),
        },
        SEARCH_LIMITS,
    );
    const groups = page['release-groups'].filter((group) => {
        const main = group['artist-credit']?.[0]?.artist;
        return main && main.id !== VARIOUS_ARTISTS && isAllowedType(group);
    });
    return byRelevance(groups, words, (g) => g.title, (g) => g.count ?? 0).slice(0, MAX_FOUND).map((group) => ({
        mbid: group.id,
        name: group.title,
        type: ALBUM_TYPES[group['primary-type']!],
        releaseDate: toDay(group['first-release-date']),
        ...toCredit(group['artist-credit']),
    }));
}

const TYPE_ORDER: MbAlbum['type'][] = ['album', 'ep', 'single'];

/** El disco con el que se enseña: suyo, mejor un álbum que un single, y el primero que salió */
function pickAlbum(recording: ApiFoundRecording, main: ApiArtist): MbAlbum | null {
    const options = (recording.releases ?? []).flatMap((release) => {
        const group = release['release-group'];
        const credit = release['artist-credit'] ?? [{ artist: main }];
        if (!group || release.status !== 'Official' || credit[0]?.artist.id !== main.id || !isAllowedType(group)) return [];
        return [{ group, credit, type: ALBUM_TYPES[group['primary-type']!], date: release.date ?? '' }];
    });
    const sortDate = (date: string) => (date || '9999').padEnd(10, '~');
    options.sort((a, b) =>
        TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type) || (sortDate(a.date) < sortDate(b.date) ? -1 : 1));
    const best = options[0];
    return best
        ? { mbid: best.group.id, name: best.group.title, type: best.type, releaseDate: toDay(best.date), ...toCredit(best.credit) }
        : null;
}

export async function searchSongs(words: string[]): Promise<MbFoundSong[]> {
    const { recordings } = await get<{ recordings: ApiFoundRecording[] }>(
        'recording',
        {
            query: `${inFields(words, 'recording', 'artist')} AND primarytype:(album OR ep OR single) AND status:official AND video:false`,
            limit: String(PAGE_SIZE),
        },
        SEARCH_LIMITS,
    );
    const found = new Map<string, MbFoundSong>();
    for (const recording of byRelevance(recordings, words, (r) => r.title, (r) => r.releases?.length ?? 0)) {
        const main = recording['artist-credit']?.[0]?.artist;
        if (!main || main.id === VARIOUS_ARTISTS || /\((live|karaoke)\b/i.test(recording.title)) continue;
        // La misma canción sale con varias grabaciones: se queda la más editada
        const key = `${main.id} ${fold(recording.title)}`;
        if (found.has(key)) continue;
        const from = pickAlbum(recording, main);
        if (!from) continue;
        found.set(key, { mbid: recording.id, name: recording.title, durationMs: recording.length ?? null, ...toCredit(recording['artist-credit']), album: from });
        if (found.size === MAX_FOUND) break;
    }
    return [...found.values()];
}
