// MusicBrainz: artistas, discos y canciones. Admite 1 petición por segundo para toda la web y a menudo
// contesta 503 (saturado): cada petición pide turno en la base de datos y se reintenta. Solo para el servidor.
import 'server-only';
import { sql } from 'drizzle-orm';
import { db } from '@/db';
import { apiFetch, assertMbids, sleep } from './http';

const API = 'https://musicbrainz.org/ws/2';
/** Un poco más de 1 segundo, por si las peticiones no tardan todas lo mismo en llegar */
const SLOT_MS = 1100;
/** Con más cola que esta no se espera: es mejor decir que está ocupado */
const MAX_QUEUE_MS = 8000;
/** Con sus servidores saturados deja pasar más o menos 1 de cada 3 (visto en diciembre de 2026) */
const ATTEMPTS = 10;
const PAGE_SIZE = 100;

/** MusicBrainz no contesta o hay demasiada cola. Se puede volver a intentar más tarde */
export class MusicBrainzBusyError extends Error {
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

async function get<T>(path: string, params: Record<string, string>): Promise<T> {
    const url = `${API}/${path}?${new URLSearchParams({ ...params, fmt: 'json' })}`;
    for (let attempt = 1; ; attempt += 1) {
        await waitForSlot();
        let reason: string;
        // Lo que pide esperar antes de repetir (Retry-After, en segundos)
        let retryAfter = 1;
        try {
            const response = await apiFetch(url);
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
        if (attempt === ATTEMPTS) throw new MusicBrainzBusyError(`MusicBrainz no contesta (${reason})`);
        await sleep(retryAfter * 1000);
    }
}

// ---------- Lo que devuelve (solo lo que se usa) ----------

interface ApiArtist {
    id: string;
    name: string;
    disambiguation?: string;
}

type ApiCredit = { artist: ApiArtist }[];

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

export interface MbAlbum {
    mbid: string;
    name: string;
    type: 'album' | 'ep' | 'single';
    releaseDate: string | null;
    artist: MbArtist;
}

export interface MbSong {
    mbid: string;
    name: string;
    durationMs: number | null;
    /** El principal: los feat. no se guardan */
    artist: MbArtist;
}

const toArtist = (a: ApiArtist): MbArtist => ({ mbid: a.id, name: a.name, disambiguation: a.disambiguation || null });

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

/** Los álbumes, EPs y singles de esos artistas (en los que son el artista principal) */
export async function fetchAlbums(artistMbids: string[]): Promise<MbAlbum[]> {
    if (artistMbids.length === 0) return [];
    assertMbids(artistMbids);
    const wanted = new Set(artistMbids);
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
            if (!type || !main || !wanted.has(main.id)) continue;
            if (group['secondary-types']?.some((secondary) => !ALLOWED_SECONDARY.has(secondary))) continue;
            found.set(group.id, {
                mbid: group.id,
                name: group.title,
                type,
                releaseDate: toDay(group['first-release-date']),
                artist: toArtist(main),
            });
        }
    }
    return [...found.values()];
}

const VIDEO_FORMATS = /dvd|blu-ray|vhs|video/i;
/** Entre ediciones del mismo día: la mundial, la europea o la española */
const PREFERRED_COUNTRIES = ['XW', 'XE', 'ES'];

/** Las canciones de un disco, en orden. De todas sus ediciones se coge la primera que salió, sin los extras de las de lujo */
export async function fetchAlbumSongs(albumMbid: string): Promise<MbSong[]> {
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

    const songs = new Map<string, MbSong>();
    for (const medium of audio[0]?.media ?? []) {
        if (VIDEO_FORMATS.test(medium.format ?? '')) continue;
        for (const { recording } of medium.tracks ?? []) {
            const main = recording['artist-credit'][0]?.artist;
            if (!main || recording.video || songs.has(recording.id)) continue;
            songs.set(recording.id, { mbid: recording.id, name: recording.title, durationMs: recording.length, artist: toArtist(main) });
        }
    }
    return [...songs.values()];
}
