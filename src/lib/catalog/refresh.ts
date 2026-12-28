// La puesta al día de cada noche: discos nuevos de los artistas que ya tenemos. Solo para el servidor.
import 'server-only';
import { asc, isNotNull, sql } from 'drizzle-orm';
import { db } from '@/db';
import { artist } from '@/db/schema';
import { BusyError, chunk, sleep } from './http';
import { syncArtistAlbums, syncItunes } from './store';

/** Pocos por petición: con todos sus discos deben caber en una página de 100 */
const ARTISTS_PER_REQUEST = 5;
const ARTISTS_PER_NIGHT = 20;
/** Pasado este tiempo no se empieza otro grupo: los que falten irán primero la noche siguiente */
const TIME_LIMIT_MS = 120_000;

const ITUNES_PER_NIGHT = 10;
/** Desde que empieza la tarea, que tiene 5 minutos */
const ITUNES_TIME_LIMIT_MS = 220_000;
/** iTunes admite unas 20 peticiones por minuto, y cada artista gasta 2 o 3 */
const ITUNES_PAUSE_MS = 12_000;

/** Revisa los que llevan más tiempo sin revisar. Los que nunca se han traído se cargan al abrir su página */
export async function refreshOldestArtists(): Promise<{ refreshed: number; failed: number }> {
    const start = Date.now();
    const oldest = await db
        .select({ id: artist.id, mbid: artist.mbid })
        .from(artist)
        .where(isNotNull(artist.albumsSyncedAt))
        .orderBy(asc(artist.albumsSyncedAt), artist.id)
        .limit(ARTISTS_PER_NIGHT);
    const result = { refreshed: 0, failed: 0 };
    for (const group of chunk(oldest, ARTISTS_PER_REQUEST)) {
        if (Date.now() - start > TIME_LIMIT_MS) break;
        try {
            await syncArtistAlbums(group);
            result.refreshed += group.length;
        } catch (error) {
            result.failed += group.length;
            if (!(error instanceof BusyError)) console.error('No se han podido revisar los discos de unos artistas', error);
        }
    }
    // Primero los que nunca se han mirado en iTunes
    const incomplete = await db
        .select({ id: artist.id })
        .from(artist)
        .where(isNotNull(artist.albumsSyncedAt))
        .orderBy(sql`${artist.itunesSyncedAt} asc nulls first`, artist.id)
        .limit(ITUNES_PER_NIGHT);
    for (const [i, { id }] of incomplete.entries()) {
        if (Date.now() - start > ITUNES_TIME_LIMIT_MS) break;
        if (i > 0) await sleep(ITUNES_PAUSE_MS);
        try {
            await syncItunes(id);
        } catch (error) {
            result.failed += 1;
            if (!(error instanceof BusyError)) console.error('No se ha podido completar un artista con iTunes', error);
        }
    }
    return result;
}
