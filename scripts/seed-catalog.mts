// Carga inicial del catálogo: los artistas de seed-artists.json con sus discos. Las canciones se traen al abrir cada disco.
// Se puede repetir: sigue por los que falten. Uso: npm run catalog:seed
// En seed-artists.json, "photo" es un archivo de Wikimedia Commons elegido a mano (en vez de la foto de Wikidata) y
// "useCover" es no usar foto: se ve la portada de su último disco. Se aplican siempre.
// Para volver a mirar los discos de todos (los nuevos que hayan salido): npm run catalog:seed -- --refresh
import { and, inArray, isNull, sql } from 'drizzle-orm';
import { db } from '@/db';
import { artist } from '@/db/schema';
import { chunk, sleep } from '@/lib/catalog/http';
import { MusicBrainzBusyError } from '@/lib/catalog/musicbrainz';
import { importArtists, setArtistPictures, syncArtistAlbums } from '@/lib/catalog/store';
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

const refresh = process.argv.includes('--refresh');
const mbids = list.map((a) => a.mbid);
const saved = await db.select({ mbid: artist.mbid }).from(artist).where(inArray(artist.mbid, mbids));
const known = new Set(saved.map((a) => a.mbid));
for (const group of chunk(mbids.filter((mbid) => !known.has(mbid)), 100)) {
    console.log(`Artistas guardados: ${await insist(() => importArtists(group))} de ${group.length}`);
}

const choices = new Map(list.flatMap((a) => (a.photo || a.useCover ? [[a.mbid, a.photo ?? null] as const] : [])));
const missing = await setArtistPictures(choices);
console.log(`Fotos elegidas: ${choices.size - missing.length} de ${choices.size}`, missing);

const pending = await db
    .select({ id: artist.id, mbid: sql<string>`${artist.mbid}`, name: artist.name })
    .from(artist)
    .where(and(inArray(artist.mbid, mbids), refresh ? undefined : isNull(artist.albumsSyncedAt)));
let done = 0;
const groups = chunk(pending, ARTISTS_PER_REQUEST);
// Tres a la vez: mientras un grupo mira sus portadas, otro pide sus discos (los turnos de MusicBrainz se respetan igual)
await Promise.all([1, 2, 3].map(async () => {
    for (let group = groups.shift(); group; group = groups.shift()) {
        const current = group;
        const albums = await insist(() => syncArtistAlbums(current));
        done += current.length;
        console.log(`${done}/${pending.length} · ${albums} discos · ${current.map((a) => a.name).join(', ')}`);
    }
}));
console.log('Catálogo cargado');
