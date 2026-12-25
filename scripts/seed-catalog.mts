// Carga inicial del catálogo: los artistas de seed-artists.json con sus discos. Las canciones se traen al abrir cada disco.
// Se puede repetir: sigue por los que falten. Uso: npm run catalog:seed
import { and, inArray, isNull } from 'drizzle-orm';
import { db } from '@/db';
import { artist } from '@/db/schema';
import { chunk, sleep } from '@/lib/catalog/http';
import { MusicBrainzBusyError } from '@/lib/catalog/musicbrainz';
import { importArtists, syncArtistAlbums } from '@/lib/catalog/store';
import list from './seed-artists.json' with { type: 'json' };

/** Pocos por petición: con todos sus discos deben caber en una página de 100 */
const ARTISTS_PER_REQUEST = 5;

/** MusicBrainz tiene ratos en los que rechaza casi todo: aquí no hay nadie esperando, así que se insiste */
async function insist<T>(task: () => Promise<T>): Promise<T> {
    for (let attempt = 1; ; attempt += 1) {
        try {
            return await task();
        } catch (error) {
            if (!(error instanceof MusicBrainzBusyError) || attempt === 4) throw error;
            await sleep(5000);
        }
    }
}

const mbids = list.map((a) => a.mbid);
const saved = await db.select({ mbid: artist.mbid }).from(artist).where(inArray(artist.mbid, mbids));
const known = new Set(saved.map((a) => a.mbid));
for (const group of chunk(mbids.filter((mbid) => !known.has(mbid)), 100)) {
    console.log(`Artistas guardados: ${await insist(() => importArtists(group))} de ${group.length}`);
}

const pending = await db
    .select({ id: artist.id, mbid: artist.mbid, name: artist.name })
    .from(artist)
    .where(and(inArray(artist.mbid, mbids), isNull(artist.albumsSyncedAt)));
let done = 0;
for (const group of chunk(pending, ARTISTS_PER_REQUEST)) {
    const albums = await insist(() => syncArtistAlbums(group));
    done += group.length;
    console.log(`${done}/${pending.length} · ${albums} discos · ${group.map((a) => a.name).join(', ')}`);
}
console.log('Catálogo cargado');
