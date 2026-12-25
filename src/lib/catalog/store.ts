// Guarda en nuestra base de datos lo que llega de MusicBrainz. Lo que ya está se actualiza, sin cambiar su id:
// las RVWs, favs y tops apuntan a él. Solo para el servidor.
import 'server-only';
import { and, eq, inArray, isNotNull, sql } from 'drizzle-orm';
import { db } from '@/db';
import { album, albumSong, artist, song } from '@/db/schema';
import { chunk } from './http';
import { fetchArtistPictures, fetchCoverUrls, type ArtistPicture } from './images';
import { fetchAlbums, fetchAlbumSongs, fetchArtists, type MbArtist } from './musicbrainz';

const ROWS_PER_INSERT = 200;

/** Guarda esos artistas con su foto. Devuelve cuántos ha encontrado */
export async function importArtists(mbids: string[]): Promise<number> {
    const [found, pictures] = await Promise.all([
        fetchArtists(mbids),
        // Sin foto se puede seguir: ya se pondrá la próxima vez
        fetchArtistPictures(mbids).catch((error): Map<string, ArtistPicture> => {
            console.error('No se han podido traer las fotos de los artistas', error);
            return new Map();
        }),
    ]);
    if (found.length === 0) return 0;
    await db
        .insert(artist)
        .values(found.map((a) => {
            const picture = pictures.get(a.mbid);
            return { ...a, pictureUrl: picture?.url, pictureCredit: picture?.credit };
        }))
        .onConflictDoUpdate({
            target: artist.mbid,
            set: {
                name: sql`excluded.name`,
                disambiguation: sql`excluded.disambiguation`,
                // Si esta vez no ha llegado foto, se queda la que había
                pictureUrl: sql`coalesce(excluded.picture_url, ${artist.pictureUrl})`,
                pictureCredit: sql`coalesce(excluded.picture_credit, ${artist.pictureCredit})`,
                updatedAt: new Date(),
            },
        });
    return found.length;
}

/** Trae los discos de esos artistas (que ya tienen que estar guardados). Devuelve cuántos */
export async function syncArtistAlbums(artists: { id: string; mbid: string }[]): Promise<number> {
    const idOf = new Map(artists.map((a) => [a.mbid, a.id]));
    const albums = await fetchAlbums([...idOf.keys()]);
    const withCover = new Set<string>();
    for (const group of chunk(albums, ROWS_PER_INSERT)) {
        const rows = await db
            .select({ mbid: album.mbid })
            .from(album)
            .where(and(inArray(album.mbid, group.map((a) => a.mbid)), isNotNull(album.coverUrl)));
        rows.forEach((row) => withCover.add(row.mbid));
    }
    const covers = await fetchCoverUrls(albums.map((a) => a.mbid).filter((mbid) => !withCover.has(mbid)));
    const rows = albums.map(({ artist: main, ...rest }) => ({
        ...rest,
        artistId: idOf.get(main.mbid)!,
        coverUrl: covers.get(rest.mbid) ?? null,
    }));
    for (const values of chunk(rows, ROWS_PER_INSERT)) {
        await db.insert(album).values(values).onConflictDoUpdate({
            target: album.mbid,
            set: {
                name: sql`excluded.name`,
                type: sql`excluded.type`,
                releaseDate: sql`excluded.release_date`,
                // La que ya tiene puede ser nuestra copia (src/lib/catalog/coverCopies.ts)
                coverUrl: sql`coalesce(${album.coverUrl}, excluded.cover_url)`,
                updatedAt: new Date(),
            },
        });
    }
    await db.update(artist).set({ albumsSyncedAt: new Date() }).where(inArray(artist.id, [...idOf.values()]));
    return rows.length;
}

/** El id nuestro de cada artista; los que no están se guardan solo con el nombre */
async function ensureArtists(artists: MbArtist[]): Promise<Map<string, string>> {
    const unique = [...new Map(artists.map((a) => [a.mbid, a])).values()];
    await db.insert(artist).values(unique).onConflictDoNothing({ target: artist.mbid });
    const rows = await db
        .select({ id: artist.id, mbid: artist.mbid })
        .from(artist)
        .where(inArray(artist.mbid, unique.map((a) => a.mbid)));
    return new Map(rows.map((row) => [row.mbid, row.id]));
}

/** Trae las canciones de un disco. Devuelve cuántas */
export async function syncAlbumSongs(target: { id: string; mbid: string; releaseDate: string | null }): Promise<number> {
    const songs = await fetchAlbumSongs(target.mbid);
    const markSynced = db.update(album).set({ songsSyncedAt: new Date() }).where(eq(album.id, target.id));
    if (songs.length === 0) {
        await markSynced;
        return 0;
    }
    const artistIds = await ensureArtists(songs.map((s) => s.artist));
    const saved = await db
        .insert(song)
        .values(songs.map((s) => ({
            mbid: s.mbid,
            name: s.name,
            durationMs: s.durationMs,
            artistId: artistIds.get(s.artist.mbid)!,
            albumId: target.id,
            releaseDate: target.releaseDate,
        })))
        .onConflictDoUpdate({
            target: song.mbid,
            set: {
                name: sql`excluded.name`,
                durationMs: sql`coalesce(excluded.duration_ms, ${song.durationMs})`,
                // Si ya se enseñaba con otro disco, se queda con ese
                albumId: sql`coalesce(${song.albumId}, excluded.album_id)`,
                updatedAt: new Date(),
            },
        })
        .returning({ id: song.id, mbid: song.mbid });
    const songIds = new Map(saved.map((row) => [row.mbid, row.id]));
    await db.batch([
        db.delete(albumSong).where(eq(albumSong.albumId, target.id)),
        // onConflict: por si dos visitas abren el disco a la vez
        db
            .insert(albumSong)
            .values(songs.map((s, i) => ({ albumId: target.id, songId: songIds.get(s.mbid)!, position: i + 1 })))
            .onConflictDoNothing(),
        markSynced,
    ]);
    return songs.length;
}
