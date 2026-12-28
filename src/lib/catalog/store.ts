// Guarda en nuestra base de datos lo que llega de MusicBrainz y de iTunes. Lo que ya está se actualiza, sin cambiar su id:
// las RVWs, favs y tops apuntan a él. Solo para el servidor.
import 'server-only';
import { and, eq, inArray, isNotNull, isNull, ne, or, sql } from 'drizzle-orm';
import { db } from '@/db';
import { album, albumSong, artist, song } from '@/db/schema';
import { BusyError, chunk } from './http';
import { fetchArtistPictures, fetchCommonsPictures, fetchCoverUrls, type ArtistPicture } from './images';
import { fetchItunesAlbumSongs, fetchItunesCatalogs, type ItunesCatalog, type ItunesSong } from './itunes';
import { fetchAlbums, fetchAlbumSongs, fetchArtists, type MbAlbum, type MbArtist, type MbFoundSong } from './musicbrainz';
import { albumKey, titleKey } from './titles';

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

/**
 * Pone las fotos elegidas a mano: el archivo de Commons de cada artista (por su id de MusicBrainz), o null para quitarle
 * la suya y que se vea la portada de su último disco. Devuelve los que no se han podido poner
 */
export async function setArtistPictures(choices: Map<string, string | null>): Promise<string[]> {
    const pictures = await fetchCommonsPictures(new Map([...choices].flatMap(([mbid, file]) => (file ? [[mbid, file]] : []))));
    const missing: string[] = [];
    for (const [mbid, file] of choices) {
        const picture = pictures.get(mbid);
        if (file && !picture) {
            missing.push(mbid);
            continue;
        }
        await db
            .update(artist)
            .set({ pictureUrl: picture?.url ?? null, pictureCredit: picture?.credit ?? null })
            .where(eq(artist.mbid, mbid));
    }
    return missing;
}

/** Un disco que solo estaba en iTunes y ahora llega de MusicBrainz sigue siendo el mismo, con el mismo id nuestro */
async function adoptItunesAlbums(albums: { mbid: string; name: string; type: MbAlbum['type']; artistId: string }[]): Promise<void> {
    if (albums.length === 0) return;
    const [old, saved] = await Promise.all([
        db
            .select({ id: album.id, name: album.name, type: album.type, artistId: album.artistId })
            .from(album)
            .where(and(isNull(album.mbid), inArray(album.artistId, [...new Set(albums.map((a) => a.artistId))]))),
        db.select({ mbid: album.mbid }).from(album).where(inArray(album.mbid, albums.map((a) => a.mbid))),
    ]);
    const taken = new Set(saved.map((a) => a.mbid));
    for (const row of old) {
        const match = albums.find((a) => !taken.has(a.mbid) && a.artistId === row.artistId && albumKey(a.name, a.type) === albumKey(row.name, row.type));
        if (!match) continue;
        taken.add(match.mbid);
        await db.update(album).set({ mbid: match.mbid }).where(eq(album.id, row.id));
    }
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
        rows.forEach((row) => row.mbid && withCover.add(row.mbid));
    }
    const covers = await fetchCoverUrls(albums.map((a) => a.mbid).filter((mbid) => !withCover.has(mbid)));
    const rows = albums.map(({ artist: main, ...rest }) => ({
        ...rest,
        artistId: idOf.get(main.mbid)!,
        coverUrl: covers.get(rest.mbid) ?? null,
    }));
    await adoptItunesAlbums(rows);
    for (const values of chunk(rows, ROWS_PER_INSERT)) {
        await db.insert(album).values(values).onConflictDoUpdate({
            target: album.mbid,
            set: {
                name: sql`excluded.name`,
                type: sql`excluded.type`,
                // Con las canciones ya traídas puede ser la de la edición de verdad: la de MusicBrainz sería la de una provisional
                releaseDate: sql`case
                    when ${album.songsSyncedAt} is not null and ${album.releaseDate} > excluded.release_date then ${album.releaseDate}
                    else excluded.release_date end`,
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

/**
 * El buscador puede haber guardado una canción de este disco con otra de sus grabaciones, o puede haber llegado antes de
 * iTunes: pasa a ser la del disco, con el mismo id nuestro, para que no salga dos veces
 */
async function adoptFoundSongs(albumId: string, songs: { mbid: string; name: string; artistId: string }[]): Promise<void> {
    const saved = await db
        .select({ id: song.id, mbid: song.mbid, name: song.name, artistId: song.artistId })
        .from(song)
        .where(or(
            eq(song.albumId, albumId),
            inArray(song.mbid, songs.map((s) => s.mbid)),
            and(isNull(song.mbid), inArray(song.artistId, songs.map((s) => s.artistId))),
        ));
    const taken = new Set(saved.map((s) => s.mbid));
    const wanted = new Set(songs.map((s) => s.mbid));
    for (const old of saved) {
        if (old.mbid && wanted.has(old.mbid)) continue;
        const match = songs.find((s) => !taken.has(s.mbid) && s.artistId === old.artistId && titleKey(s.name) === titleKey(old.name));
        if (!match) continue;
        taken.add(match.mbid);
        await db.update(song).set({ mbid: match.mbid }).where(eq(song.id, old.id));
    }
}

/**
 * Borra las canciones que estaban en la lista de un disco y ya no están (eran provisionales o se han corregido).
 * Se quedan las que están en otro disco y las que alguien ha reseñado o tiene en favs o en su top
 */
async function deleteDroppedSongs(previous: string[], current: string[]): Promise<void> {
    const dropped = previous.filter((songId) => !current.includes(songId));
    if (dropped.length === 0) return;
    await db.delete(song).where(and(
        inArray(song.id, dropped),
        ...['album_song', 'review', 'fav_song', 'top_song'].map(
            (table) => sql`not exists (select 1 from ${sql.raw(table)} x where x.song_id = ${song.id})`,
        ),
    ));
}

/** Lo que hace falta saber de un disco para traer sus canciones */
export const ALBUM_TARGET = { id: album.id, mbid: album.mbid, itunesId: album.itunesId, artistId: album.artistId, releaseDate: album.releaseDate };
interface AlbumTarget { id: string; mbid: string | null; itunesId: string | null; artistId: string; releaseDate: string | null }

/** Trae las canciones de un disco. Devuelve cuántas */
export async function syncAlbumSongs(target: AlbumTarget): Promise<number> {
    if (!target.mbid) return syncItunesAlbumSongs(target);
    const { songs, isProvisional, releaseDate: realDate } = await fetchAlbumSongs(target.mbid);
    const releaseDate = realDate ?? target.releaseDate;
    const markSynced = db.update(album).set({ songsSyncedAt: new Date(), releaseDate }).where(eq(album.id, target.id));
    const previous = (await db.select({ id: albumSong.songId }).from(albumSong).where(eq(albumSong.albumId, target.id))).map((row) => row.id);
    if (songs.length === 0) {
        // Si no hay ninguna edición se deja la lista que hubiera; si solo las hay provisionales, no vale
        if (isProvisional) {
            await db.delete(albumSong).where(eq(albumSong.albumId, target.id));
            await deleteDroppedSongs(previous, []);
        }
        await markSynced;
        return 0;
    }
    const artistIds = await ensureArtists(songs.map((s) => s.artist));
    await adoptFoundSongs(target.id, songs.map((s) => ({ mbid: s.mbid, name: s.name, artistId: artistIds.get(s.artist.mbid)! })));
    const saved = await db
        .insert(song)
        .values(songs.map((s) => ({
            mbid: s.mbid,
            name: s.name,
            durationMs: s.durationMs,
            artistId: artistIds.get(s.artist.mbid)!,
            albumId: target.id,
            releaseDate,
        })))
        .onConflictDoUpdate({
            target: song.mbid,
            set: {
                name: sql`excluded.name`,
                durationMs: sql`coalesce(excluded.duration_ms, ${song.durationMs})`,
                // Si ya se enseñaba con otro disco, se queda con ese
                albumId: sql`coalesce(${song.albumId}, excluded.album_id)`,
                releaseDate: sql`case when ${song.albumId} is distinct from excluded.album_id and ${song.albumId} is not null
                    then ${song.releaseDate} else excluded.release_date end`,
                updatedAt: new Date(),
            },
        })
        .returning({ id: song.id, mbid: song.mbid });
    const songIds = new Map(saved.map((row) => [row.mbid!, row.id]));
    await db.batch([
        db.delete(albumSong).where(eq(albumSong.albumId, target.id)),
        // onConflict: por si dos visitas abren el disco a la vez
        db
            .insert(albumSong)
            .values(songs.map((s, i) => ({ albumId: target.id, songId: songIds.get(s.mbid)!, position: i + 1 })))
            .onConflictDoNothing(),
        markSynced,
    ]);
    await deleteDroppedSongs(previous, [...songIds.values()]);
    return songs.length;
}

/** Los discos salidos hace menos de esto (o que aún no han salido) pueden cambiar de canciones */
const RECENT_DAYS = 90;

/** Vuelve a mirar las canciones de un disco reciente o sin lista, como mucho una vez al día. Para después de contestar */
export async function recheckAlbumSongs(albumId: string): Promise<void> {
    // Se marca antes de pedirlas: si lo abren varios a la vez, solo se piden una
    const [target] = await db
        .update(album)
        .set({ songsSyncedAt: new Date() })
        .where(and(
            eq(album.id, albumId),
            sql`${album.songsSyncedAt} < now() - interval '1 day'`,
            or(
                sql`${album.releaseDate} > current_date - ${RECENT_DAYS}::int`,
                sql`not exists (select 1 from album_song x where x.album_id = ${album.id})`,
            ),
        ))
        .returning(ALBUM_TARGET);
    if (!target) return;
    try {
        await syncAlbumSongs(target);
    } catch (error) {
        if (!(error instanceof BusyError)) console.error('No se han podido revisar las canciones de un disco', error);
    }
}

// ---------- Lo que falta en MusicBrainz ----------

/** Guarda las que falten de ese artista. Devuelve los ids nuestros, en el mismo orden */
async function saveItunesSongs(artistId: string, songs: (ItunesSong & { albumId: string; releaseDate: string | null })[]): Promise<string[]> {
    if (songs.length === 0) return [];
    const savedIds = async () => {
        const rows = await db
            .select({ id: song.id, name: song.name })
            .from(song)
            .where(eq(song.artistId, artistId))
            .orderBy(song.createdAt, song.id);
        // Del revés, para que con repetidas gane la primera que se guardó
        return new Map(rows.reverse().map((row) => [titleKey(row.name), row.id]));
    };
    const known = await savedIds();
    // La misma canción sale en un single y en su disco: se queda la primera
    const fresh = new Map<string, typeof song.$inferInsert>();
    for (const { itunesId, name, durationMs, albumId, releaseDate } of songs) {
        const key = titleKey(name);
        if (!known.has(key) && !fresh.has(key)) fresh.set(key, { itunesId, name, durationMs, artistId, albumId, releaseDate });
    }
    for (const values of chunk([...fresh.values()], ROWS_PER_INSERT)) {
        await db.insert(song).values(values).onConflictDoNothing({ target: song.itunesId });
    }
    const saved = fresh.size > 0 ? await savedIds() : known;
    return songs.flatMap((s) => saved.get(titleKey(s.name)) ?? []);
}

async function syncItunesAlbumSongs({ id, itunesId, artistId, releaseDate }: AlbumTarget): Promise<number> {
    const found = await fetchItunesAlbumSongs(itunesId!);
    const markSynced = db.update(album).set({ songsSyncedAt: new Date() }).where(eq(album.id, id));
    if (found.length === 0) {
        await markSynced;
        return 0;
    }
    const songIds = [...new Set(await saveItunesSongs(artistId, found.map((s) => ({ ...s, albumId: id, releaseDate }))))];
    await db.batch([
        db.delete(albumSong).where(eq(albumSong.albumId, id)),
        db.insert(albumSong).values(songIds.map((songId, i) => ({ albumId: id, songId, position: i + 1 }))).onConflictDoNothing(),
        markSynced,
    ]);
    return songIds.length;
}

/** Cuál es, de los que se llaman igual: el que tenga más títulos de los que ya conocemos */
function pickNamesake(catalogs: ItunesCatalog[], known: Set<string>, isOnlyOne: boolean): ItunesCatalog | undefined {
    // Sin ningún título con el que comparar, solo si no hay duda
    if (known.size === 0) return isOnlyOne && catalogs.length === 1 ? catalogs[0] : undefined;
    const inCommon = ({ albums, songs }: ItunesCatalog) =>
        new Set([...albums, ...songs].map((item) => titleKey(item.name)).filter((key) => known.has(key))).size;
    return catalogs
        .map((catalog) => ({ catalog, count: inCommon(catalog) }))
        .filter(({ count }) => count > 0)
        .sort((a, b) => b.count - a.count)[0]?.catalog;
}

/**
 * Añade los discos y canciones de un artista que están en iTunes y no tenemos. Se le reconoce por los títulos que ya
 * conocemos. Devuelve si se ha encontrado
 */
export async function syncItunes(artistId: string): Promise<boolean> {
    const [target] = await db
        .select({ name: artist.name, itunesId: artist.itunesId, disambiguation: artist.disambiguation })
        .from(artist)
        .where(eq(artist.id, artistId));
    if (!target) return false;
    const found = await fetchItunesCatalogs(target);
    const [savedAlbums, savedSongs, others] = await Promise.all([
        db
            .select({ id: album.id, name: album.name, type: album.type, itunesId: album.itunesId, releaseDate: album.releaseDate })
            .from(album)
            .where(eq(album.artistId, artistId)),
        db.select({ name: song.name }).from(song).where(eq(song.artistId, artistId)),
        found.length === 0 ? [] : db
            .select({ itunesId: artist.itunesId })
            .from(artist)
            .where(and(ne(artist.id, artistId), inArray(artist.itunesId, found.map((c) => c.itunesId)))),
    ]);
    const free = found.filter((catalog) => !others.some((o) => o.itunesId === catalog.itunesId));
    const chosen = target.itunesId
        ? free[0]
        : pickNamesake(free, new Set([...savedAlbums, ...savedSongs].map((item) => titleKey(item.name))), !target.disambiguation && others.length === 0);
    if (chosen) {
        // Cada disco de iTunes, con el nuestro
        const known = new Map(savedAlbums.map((a) => [albumKey(a.name, a.type), a.itunesId]));
        const knownIds = new Set(savedAlbums.map((a) => a.itunesId));
        // De las ediciones repetidas, la del nombre más corto (sin "Deluxe") y la más antigua
        const albums = [...chosen.albums].sort((a, b) => a.name.length - b.name.length || Number(a.itunesId) - Number(b.itunesId));
        const fresh = albums.filter((a) => {
            const key = albumKey(a.name, a.type);
            if (known.has(key) || knownIds.has(a.itunesId)) return false;
            known.set(key, a.itunesId);
            return true;
        });
        for (const values of chunk(fresh, ROWS_PER_INSERT)) {
            await db.insert(album).values(values.map((a) => ({ ...a, artistId }))).onConflictDoNothing({ target: album.itunesId });
        }
        const rows = await db
            .select({ id: album.id, name: album.name, type: album.type, releaseDate: album.releaseDate })
            .from(album)
            .where(eq(album.artistId, artistId));
        const ours = new Map(rows.map((row) => [albumKey(row.name, row.type), row]));
        const albumOf = new Map(chosen.albums.map((a) => [a.itunesId, ours.get(albumKey(a.name, a.type))]));
        const songs = chosen.songs.flatMap((s) => {
            const owner = albumOf.get(s.albumItunesId);
            return owner ? [{ ...s, albumId: owner.id, releaseDate: owner.releaseDate, isSingle: owner.type === 'single' }] : [];
        });
        // Se enseñan con su disco, mejor que con el single
        songs.sort((a, b) => Number(a.isSingle) - Number(b.isSingle));
        await saveItunesSongs(artistId, songs);
    }
    await db.update(artist).set({ itunesSyncedAt: new Date(), ...(chosen && { itunesId: chosen.itunesId }) }).where(eq(artist.id, artistId));
    return !!chosen;
}

/** La discografía entera: la de MusicBrainz, si aún no está, y lo que falte de iTunes */
export async function completeArtist(target: { id: string; mbid: string; albumsSyncedAt: Date | null }): Promise<void> {
    if (target.albumsSyncedAt) {
        await syncItunes(target.id);
        return;
    }
    // MusicBrainz falla a menudo: si ya se conoce algún disco, iTunes no le espera
    const hasTitles = (await db.$count(album, eq(album.artistId, target.id))) > 0;
    const isDone = hasTitles && (await syncItunes(target.id));
    await syncArtistAlbums([target]);
    if (!isDone) await syncItunes(target.id);
}

// ---------- Lo que encuentra el buscador ----------
// Lo que ya estaba no se toca. Devuelven los ids nuestros, en el mismo orden

/** Hay alguien esperando: si no se sabe a tiempo si un disco tiene portada, se da por hecho que sí */
const COVER_TIMEOUT_MS = 2500;

/** Como ensureArtists, pero a los nuevos les busca foto */
async function ensureArtistsWithPicture(artists: MbArtist[]): Promise<Map<string, string>> {
    const unique = [...new Map(artists.map((a) => [a.mbid, a])).values()];
    const saved = await db.select({ mbid: artist.mbid }).from(artist).where(inArray(artist.mbid, unique.map((a) => a.mbid)));
    const known = new Set(saved.map((a) => a.mbid));
    const fresh = unique.filter((a) => !known.has(a.mbid));
    if (fresh.length > 0) {
        const pictures = await fetchArtistPictures(fresh.map((a) => a.mbid)).catch((error): Map<string, ArtistPicture> => {
            console.error('No se han podido traer las fotos de los artistas', error);
            return new Map();
        });
        await db
            .insert(artist)
            .values(fresh.map((a) => ({ ...a, pictureUrl: pictures.get(a.mbid)?.url, pictureCredit: pictures.get(a.mbid)?.credit })))
            .onConflictDoNothing({ target: artist.mbid });
    }
    return ensureArtists(unique);
}

export async function saveFoundArtists(artists: MbArtist[]): Promise<string[]> {
    if (artists.length === 0) return [];
    const ids = await ensureArtistsWithPicture(artists);
    return artists.map((a) => ids.get(a.mbid)!);
}

export async function saveFoundAlbums(albums: MbAlbum[]): Promise<string[]> {
    if (albums.length === 0) return [];
    const mbids = [...new Set(albums.map((a) => a.mbid))];
    const saved = await db.select({ mbid: album.mbid }).from(album).where(inArray(album.mbid, mbids));
    const known = new Set(saved.map((a) => a.mbid));
    const fresh = [...new Map(albums.filter((a) => !known.has(a.mbid)).map((a) => [a.mbid, a])).values()];
    if (fresh.length > 0) {
        const [artistIds, covers] = await Promise.all([
            ensureArtistsWithPicture(fresh.map((a) => a.artist)),
            fetchCoverUrls(fresh.map((a) => a.mbid), COVER_TIMEOUT_MS),
        ]);
        const values = fresh.map(({ artist: main, ...rest }) => ({
            ...rest,
            artistId: artistIds.get(main.mbid)!,
            coverUrl: covers.get(rest.mbid) ?? null,
        }));
        await adoptItunesAlbums(values);
        await db
            .insert(album)
            .values(values)
            // Los que solo estaban en iTunes no tenían portada
            .onConflictDoUpdate({ target: album.mbid, set: { coverUrl: sql`coalesce(${album.coverUrl}, excluded.cover_url)` } });
    }
    const rows = await db.select({ id: album.id, mbid: album.mbid }).from(album).where(inArray(album.mbid, mbids));
    const ids = new Map(rows.map((row) => [row.mbid, row.id]));
    return albums.map((a) => ids.get(a.mbid)!);
}

export async function saveFoundSongs(songs: MbFoundSong[]): Promise<string[]> {
    if (songs.length === 0) return [];
    const albumIds = await saveFoundAlbums(songs.map((s) => s.album));
    const artistIds = await ensureArtists(songs.map((s) => s.artist));
    // Puede estar ya con otra grabación: cuenta como la misma si coinciden el artista y el nombre
    const key = (artistId: string, name: string) => `${artistId} ${titleKey(name)}`;
    const savedIds = async () => {
        const rows = await db
            .select({ id: song.id, name: song.name, artistId: song.artistId })
            .from(song)
            .where(inArray(song.artistId, [...artistIds.values()]))
            .orderBy(song.createdAt, song.id);
        // Del revés, para que con repetidas gane la primera que se guardó
        return new Map(rows.reverse().map((row) => [key(row.artistId, row.name), row.id]));
    };
    const rows = songs.map((s, i) => ({
        mbid: s.mbid,
        name: s.name,
        durationMs: s.durationMs,
        artistId: artistIds.get(s.artist.mbid)!,
        albumId: albumIds[i],
        releaseDate: s.album.releaseDate,
    }));
    const known = await savedIds();
    const fresh = rows.filter((row) => !known.has(key(row.artistId, row.name)));
    if (fresh.length === 0) return rows.map((row) => known.get(key(row.artistId, row.name))!);
    await db.insert(song).values(fresh).onConflictDoNothing({ target: song.mbid });
    const saved = await savedIds();
    return rows.flatMap((row) => saved.get(key(row.artistId, row.name)) ?? []);
}
