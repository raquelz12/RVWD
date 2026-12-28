// Guarda en nuestra base de datos lo que llega de MusicBrainz y de iTunes. Lo que ya está se actualiza, sin cambiar su id:
// las RVWs, favs y tops apuntan a él. Solo para el servidor.
import 'server-only';
import { and, eq, inArray, isNotNull, isNull, ne, or, sql } from 'drizzle-orm';
import { db } from '@/db';
import { album, albumArtist, albumSong, artist, song, songArtist } from '@/db/schema';
import { fold } from '@/utils/fold';
import { foldedText } from '../foldedText';
import { BusyError, chunk } from './http';
import { fetchArtistPictures, fetchCommonsPictures, fetchCoverUrls, type ArtistPicture } from './images';
import { fetchItunesAlbumSongs, fetchItunesCatalogs, isNamedIn, type ItunesAlbum, type ItunesCatalog, type ItunesSong } from './itunes';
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
    await adoptItunesArtists(found);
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

/**
 * Un artista que solo estaba en iTunes y ahora llega de MusicBrainz sigue siendo el mismo. Solo se le conoce por el
 * nombre: si hay más de uno que se llame así, no se toca
 */
async function adoptItunesArtists(artists: MbArtist[]): Promise<void> {
    if (artists.length === 0) return;
    const old = await db
        .select({ id: artist.id, name: artist.name })
        .from(artist)
        .where(and(isNull(artist.mbid), inArray(foldedText(artist.name), [...new Set(artists.map((a) => fold(a.name)))])));
    if (old.length === 0) return;
    const saved = await db.select({ mbid: artist.mbid }).from(artist).where(inArray(artist.mbid, artists.map((a) => a.mbid)));
    const taken = new Set(saved.map((a) => a.mbid));
    for (const row of old) {
        const isSame = (other: { name: string }) => fold(other.name) === fold(row.name);
        const matches = artists.filter(isSame);
        if (matches.length !== 1 || old.filter(isSame).length !== 1 || taken.has(matches[0].mbid)) continue;
        await db.update(artist).set({ mbid: matches[0].mbid, disambiguation: matches[0].disambiguation }).where(eq(artist.id, row.id));
    }
}

type Linked = 'song' | 'album';
const LINKS = {
    song: { table: song, add: (rows: { id: string; artistId: string }[]) => db.insert(songArtist).values(rows.map((l) => ({ songId: l.id, artistId: l.artistId }))).onConflictDoNothing() },
    album: { table: album, add: (rows: { id: string; artistId: string }[]) => db.insert(albumArtist).values(rows.map((l) => ({ albumId: l.id, artistId: l.artistId }))).onConflictDoNothing() },
};

async function addLinks(kind: Linked, links: { id: string; artistId: string }[]): Promise<void> {
    for (const rows of chunk(links, ROWS_PER_INSERT)) await LINKS[kind].add(rows);
}

/** Los otros artistas de cada canción o disco. Solo se enlazan los que ya tenemos: los demás están en credit */
async function linkGuests(kind: Linked, items: { id: string | undefined; guests: MbArtist[] }[]): Promise<void> {
    const mbids = [...new Set(items.flatMap((item) => item.guests.map((g) => g.mbid)))];
    if (mbids.length === 0) return;
    const rows = await db.select({ id: artist.id, mbid: artist.mbid }).from(artist).where(inArray(artist.mbid, mbids));
    const idOf = new Map(rows.map((row) => [row.mbid, row.id]));
    await addLinks(kind, items.flatMap(({ id, guests }) => guests.flatMap((g) => {
        const artistId = idOf.get(g.mbid);
        return id && artistId ? [{ id, artistId }] : [];
    })));
}

/** Pone los nombres de todos los artistas en lo que se guardó solo con el principal */
async function fillCredits(kind: Linked, items: { id: string | undefined; credit: string | null }[]): Promise<void> {
    const { table } = LINKS[kind];
    const rows = [...new Map(items.flatMap(({ id, credit }) => (id && credit ? [[id, credit] as const] : [])))];
    for (const group of chunk(rows, ROWS_PER_INSERT)) {
        const values = sql.join(group.map(([id, credit]) => sql`(${id}::text, ${credit}::text)`), sql`, `);
        await db.execute(sql`update ${table} set credit = v.credit from (values ${values}) as v(id, credit) where ${table}.id = v.id and ${table}.credit is null`);
    }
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

/** Trae los discos de esos artistas (que ya tienen que estar guardados), también los que hacen con otros. Devuelve cuántos */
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
    const others = albums.filter((a) => !idOf.has(a.artist.mbid)).map((a) => a.artist);
    const otherIds = others.length > 0 ? await ensureArtists(others) : new Map<string, string>();
    const rows = albums.map(({ artist: main, mbid, name, type, releaseDate, credit }) => ({
        mbid, name, type, releaseDate, credit,
        artistId: (idOf.get(main.mbid) ?? otherIds.get(main.mbid))!,
        coverUrl: covers.get(mbid) ?? null,
    }));
    await adoptItunesAlbums(rows);
    const saved = new Map<string | null, string>();
    for (const values of chunk(rows, ROWS_PER_INSERT)) {
        const inserted = await db.insert(album).values(values).onConflictDoUpdate({
            target: album.mbid,
            set: {
                name: sql`excluded.name`,
                credit: sql`coalesce(excluded.credit, ${album.credit})`,
                type: sql`excluded.type`,
                // Con las canciones ya traídas puede ser la de la edición de verdad: la de MusicBrainz sería la de una provisional
                releaseDate: sql`case
                    when ${album.songsSyncedAt} is not null and ${album.releaseDate} > excluded.release_date then ${album.releaseDate}
                    else excluded.release_date end`,
                // La que ya tiene puede ser nuestra copia (src/lib/catalog/coverCopies.ts)
                coverUrl: sql`coalesce(${album.coverUrl}, excluded.cover_url)`,
                updatedAt: new Date(),
            },
        }).returning({ id: album.id, mbid: album.mbid });
        inserted.forEach((row) => saved.set(row.mbid, row.id));
    }
    await linkGuests('album', albums.map((a) => ({ id: saved.get(a.mbid), guests: a.guests })));
    await db.update(artist).set({ albumsSyncedAt: new Date() }).where(inArray(artist.id, [...idOf.values()]));
    return rows.length;
}

/** El id nuestro de cada artista; los que no están se guardan solo con el nombre */
async function ensureArtists(artists: MbArtist[]): Promise<Map<string, string>> {
    const unique = [...new Map(artists.map((a) => [a.mbid, a])).values()];
    await adoptItunesArtists(unique);
    await db.insert(artist).values(unique).onConflictDoNothing({ target: artist.mbid });
    const rows = await db
        .select({ id: artist.id, mbid: artist.mbid })
        .from(artist)
        .where(inArray(artist.mbid, unique.map((a) => a.mbid)));
    return new Map(rows.map((row) => [row.mbid!, row.id]));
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
            credit: s.credit,
            artistId: artistIds.get(s.artist.mbid)!,
            albumId: target.id,
            releaseDate,
        })))
        .onConflictDoUpdate({
            target: song.mbid,
            set: {
                name: sql`excluded.name`,
                durationMs: sql`coalesce(excluded.duration_ms, ${song.durationMs})`,
                credit: sql`coalesce(excluded.credit, ${song.credit})`,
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
    await linkGuests('song', songs.map((s) => ({ id: songIds.get(s.mbid), guests: s.guests })));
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

/** Con los datos de iTunes y a quién pertenece aquí */
type NewSong = Omit<ItunesSong, 'credit' | 'albumItunesId'> & { artistId: string; credit: string | null; albumId: string | null; releaseDate: string | null };
type NewAlbum = ItunesAlbum & { artistId: string };

/** null si solo dice el nombre del principal */
const creditUnless = (credit: string | null, mainName: string) => (credit && titleKey(credit) !== titleKey(mainName) ? credit : null);

/** Guarda las que falten. Devuelve los ids nuestros, en el mismo orden */
async function saveItunesSongs(songs: NewSong[]): Promise<(string | undefined)[]> {
    if (songs.length === 0) return [];
    const key = (artistId: string, name: string) => `${artistId} ${titleKey(name)}`;
    const savedIds = async () => {
        const rows = await db
            .select({ id: song.id, name: song.name, artistId: song.artistId })
            .from(song)
            .where(inArray(song.artistId, [...new Set(songs.map((s) => s.artistId))]))
            .orderBy(song.createdAt, song.id);
        // Del revés, para que con repetidas gane la primera que se guardó
        return new Map(rows.reverse().map((row) => [key(row.artistId, row.name), row.id]));
    };
    const known = await savedIds();
    // La misma canción sale en un single y en su disco: se queda la primera
    const fresh = new Map<string, typeof song.$inferInsert>();
    for (const { itunesId, name, durationMs, artistId, credit, albumId, releaseDate } of songs) {
        const songKey = key(artistId, name);
        if (!known.has(songKey) && !fresh.has(songKey)) fresh.set(songKey, { itunesId, name, durationMs, artistId, credit, albumId, releaseDate });
    }
    for (const values of chunk([...fresh.values()], ROWS_PER_INSERT)) {
        await db.insert(song).values(values).onConflictDoNothing({ target: song.itunesId });
    }
    const saved = fresh.size > 0 ? await savedIds() : known;
    const ids = songs.map((s) => saved.get(key(s.artistId, s.name)));
    await fillCredits('song', songs.map((s, i) => ({ id: ids[i], credit: s.credit })));
    return ids;
}

/** Guarda los que falten. Devuelve el nuestro de cada uno, por su id de iTunes */
async function saveItunesAlbums(albums: NewAlbum[]): Promise<Map<string, { id: string; type: ItunesAlbum['type']; releaseDate: string | null }>> {
    if (albums.length === 0) return new Map();
    const key = (a: { artistId: string; name: string; type: ItunesAlbum['type'] }) => `${a.artistId} ${albumKey(a.name, a.type)}`;
    const findSaved = () => db
        .select({ id: album.id, artistId: album.artistId, name: album.name, type: album.type, mbid: album.mbid, itunesId: album.itunesId, releaseDate: album.releaseDate })
        .from(album)
        .where(inArray(album.artistId, [...new Set(albums.map((a) => a.artistId))]));
    const before = await findSaved();
    // Los que solo están en iTunes se ponen al día: el nombre o el tipo pueden haber cambiado
    const current = new Map(albums.map((a) => [a.itunesId, a]));
    for (const row of before) {
        const now = row.mbid === null && row.itunesId ? current.get(row.itunesId) : undefined;
        if (!now || (now.name === row.name && now.type === row.type)) continue;
        await db.update(album).set({ name: now.name, type: now.type }).where(eq(album.id, row.id));
        Object.assign(row, { name: now.name, type: now.type });
    }
    const known = new Set(before.map(key));
    const knownIds = new Set(before.map((a) => a.itunesId));
    // De las ediciones repetidas, la del nombre más corto (sin "Deluxe") y la más antigua
    const sorted = [...albums].sort((a, b) => a.name.length - b.name.length || Number(a.itunesId) - Number(b.itunesId));
    const fresh = sorted.filter((a) => {
        if (known.has(key(a)) || knownIds.has(a.itunesId)) return false;
        known.add(key(a));
        return true;
    });
    for (const values of chunk(fresh, ROWS_PER_INSERT)) {
        await db.insert(album).values(values.map(({ itunesId, name, type, releaseDate, credit, artistId }) => ({ itunesId, name, type, releaseDate, credit, artistId })))
            .onConflictDoNothing({ target: album.itunesId });
    }
    const ours = new Map((fresh.length > 0 ? await findSaved() : before).map((row) => [key(row), row]));
    await fillCredits('album', albums.map((a) => ({ id: ours.get(key(a))?.id, credit: a.credit })));
    return new Map(albums.flatMap((a) => {
        const row = ours.get(key(a));
        return row ? [[a.itunesId, row] as const] : [];
    }));
}

/** El id nuestro de los artistas de iTunes; los que no están se guardan solo con el nombre */
async function ensureItunesArtists(names: Map<string, string>): Promise<Map<string, string>> {
    if (names.size === 0) return new Map();
    const byItunesId = async () => {
        const rows = await db.select({ id: artist.id, itunesId: artist.itunesId }).from(artist).where(inArray(artist.itunesId, [...names.keys()]));
        return new Map(rows.map((row) => [row.itunesId!, row.id]));
    };
    const known = await byItunesId();
    const missing = [...names].filter(([itunesId]) => !known.has(itunesId));
    if (missing.length === 0) return known;
    // Puede estar ya, de MusicBrainz, sin saberse su id de iTunes: vale si solo hay uno con ese nombre
    const namesakes = await db
        .select({ id: artist.id, name: artist.name })
        .from(artist)
        .where(and(isNull(artist.itunesId), inArray(foldedText(artist.name), missing.map(([, name]) => fold(name)))));
    const same = new Map<string, string>();
    for (const [itunesId, name] of missing) {
        const matches = namesakes.filter((row) => fold(row.name) === fold(name));
        if (matches.length === 1 && missing.filter(([, other]) => fold(other) === fold(name)).length === 1) same.set(itunesId, matches[0].id);
    }
    const fresh = missing.filter(([itunesId]) => !same.has(itunesId));
    if (fresh.length > 0) await db.insert(artist).values(fresh.map(([itunesId, name]) => ({ itunesId, name }))).onConflictDoNothing({ target: artist.itunesId });
    return new Map([...(fresh.length > 0 ? await byItunesId() : known), ...same]);
}

/** Lo que hace con otros artistas: se guarda en el principal y se enlaza con él */
async function saveCollaborations(artistId: string, { guestAlbums, guestSongs, mains }: ItunesCatalog): Promise<void> {
    // De un recopilatorio no se sabe su disco, y ahí el orden de los artistas puede ser otro: vale el de su single
    const placed = guestSongs.map((s) => {
        const single = s.release ? undefined : guestAlbums.find((a) => a.type === 'single' && titleKey(a.name) === titleKey(s.name));
        return single ? { ...s, mainItunesId: single.mainItunesId, albumItunesId: single.itunesId, credit: single.credit ?? s.credit, release: single } : s;
    });
    // Si sale en varios sitios, se queda la del disco en el que él también es artista
    const isListed = (s: { albumItunesId: string }) => guestAlbums.some((a) => a.itunesId === s.albumItunesId);
    placed.sort((x, y) => Number(isListed(y)) - Number(isListed(x)));
    const mainIds = await ensureItunesArtists(mains);
    const owned = <T extends { mainItunesId: string; credit: string | null }>(items: T[]) => items.flatMap((item) => {
        const owner = mainIds.get(item.mainItunesId);
        return owner && owner !== artistId ? [{ ...item, artistId: owner, credit: creditUnless(item.credit, mains.get(item.mainItunesId)!) }] : [];
    });
    // Puede estar ya con otro como principal: MusicBrainz e iTunes no siempre ponen el mismo, ni iTunes en cada disco
    const seen = await db
        .select({ artistId: song.artistId, name: song.name, credit: song.credit })
        .from(songArtist)
        .innerJoin(song, eq(song.id, songArtist.songId))
        .where(eq(songArtist.artistId, artistId));
    const albums = owned(guestAlbums);
    const songs = owned(placed).filter((s) => {
        const mainName = mains.get(s.mainItunesId)!;
        const isRepeated = seen.some((other) => other.artistId !== s.artistId && titleKey(other.name) === titleKey(s.name) && isNamedIn(other.credit ?? '', mainName));
        if (!isRepeated) seen.push(s);
        return !isRepeated;
    });
    const listed = new Set(albums.map((a) => a.itunesId));
    // El disco de otro en el que solo sale en alguna canción no está en la lista: se saca de la canción
    const fromSongs = songs.flatMap((s) => (s.release && !listed.has(s.release.itunesId) ? [{ ...s.release, artistId: s.artistId }] : []));
    const saved = await saveItunesAlbums([...albums, ...new Map(fromSongs.map((a) => [a.itunesId, a])).values()]);
    await addLinks('album', albums.flatMap((a) => {
        const row = saved.get(a.itunesId);
        return row ? [{ id: row.id, artistId }] : [];
    }));
    const rows = songs.map((s) => {
        const owner = s.release ? saved.get(s.albumItunesId) : undefined;
        return { ...s, albumId: owner?.id ?? null, releaseDate: owner?.releaseDate ?? null, isSingle: owner?.type === 'single' };
    });
    rows.sort((a, b) => Number(a.isSingle) - Number(b.isSingle));
    const songIds = await saveItunesSongs(rows);
    await addLinks('song', songIds.flatMap((id) => (id ? [{ id, artistId }] : [])));
}

async function syncItunesAlbumSongs({ id, itunesId, artistId, releaseDate }: AlbumTarget): Promise<number> {
    const found = await fetchItunesAlbumSongs(itunesId!);
    const markSynced = db.update(album).set({ songsSyncedAt: new Date() }).where(eq(album.id, id));
    if (found.length === 0) {
        await markSynced;
        return 0;
    }
    const [main] = await db.select({ name: artist.name }).from(artist).where(eq(artist.id, artistId));
    const saved = await saveItunesSongs(found.map((s) => ({ ...s, credit: creditUnless(s.credit, main.name), artistId, albumId: id, releaseDate })));
    const songIds = [...new Set(saved)].filter((songId) => songId !== undefined);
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
    const inCommon = ({ albums, songs, guestAlbums, guestSongs }: ItunesCatalog) =>
        new Set([...albums, ...songs, ...guestAlbums, ...guestSongs].map((item) => titleKey(item.name)).filter((key) => known.has(key))).size;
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
    const [titles, others] = await Promise.all([
        // También lo que hace con otros
        db.execute<{ name: string }>(sql`
            select name from album where artist_id = ${artistId} or id in (select album_id from album_artist where artist_id = ${artistId})
            union select name from song where artist_id = ${artistId} or id in (select song_id from song_artist where artist_id = ${artistId})`),
        found.length === 0 ? [] : db
            .select({ itunesId: artist.itunesId })
            .from(artist)
            .where(and(ne(artist.id, artistId), inArray(artist.itunesId, found.map((c) => c.itunesId)))),
    ]);
    const free = found.filter((catalog) => !others.some((o) => o.itunesId === catalog.itunesId));
    let chosen = target.itunesId
        ? free[0]
        : pickNamesake(free, new Set(titles.rows.map((item) => titleKey(item.name))), !target.disambiguation && others.length === 0);
    if (chosen && found.length > 1) {
        // Ahora que se sabe cuál es, se piden también sus colaboraciones. Si no hay sitio, la próxima vez ya se sabe
        await db.update(artist).set({ itunesId: chosen.itunesId }).where(eq(artist.id, artistId));
        [chosen] = await fetchItunesCatalogs({ name: target.name, itunesId: chosen.itunesId }, true);
    }
    if (chosen) {
        const own = <T extends { credit: string | null }>(item: T) => ({ ...item, artistId, credit: creditUnless(item.credit, target.name) });
        const albums = await saveItunesAlbums(chosen.albums.map(own));
        const songs = chosen.songs.flatMap((s) => {
            const owner = albums.get(s.albumItunesId);
            return owner ? [{ ...own(s), albumId: owner.id, releaseDate: owner.releaseDate, isSingle: owner.type === 'single' }] : [];
        });
        // Se enseñan con su disco, mejor que con el single
        songs.sort((a, b) => Number(a.isSingle) - Number(b.isSingle));
        await saveItunesSongs(songs);
        await saveCollaborations(artistId, chosen);
    }
    await db.update(artist).set({ itunesSyncedAt: new Date(), ...(chosen && { itunesId: chosen.itunesId }) }).where(eq(artist.id, artistId));
    return !!chosen;
}

/** La discografía entera: la de MusicBrainz, si aún no está, y lo que falte de iTunes */
export async function completeArtist({ id, mbid, albumsSyncedAt }: { id: string; mbid: string | null; albumsSyncedAt: Date | null }): Promise<void> {
    if (!mbid || albumsSyncedAt) {
        await syncItunes(id);
        return;
    }
    // MusicBrainz falla a menudo: si ya se conoce algún disco, iTunes no le espera
    const hasTitles = (await db.$count(album, eq(album.artistId, id))) > 0;
    const isDone = hasTitles && (await syncItunes(id));
    await syncArtistAlbums([{ id, mbid }]);
    if (!isDone) await syncItunes(id);
}

// ---------- Lo que encuentra el buscador ----------
// Lo que ya estaba no se toca. Devuelven los ids nuestros, en el mismo orden

/** Hay alguien esperando: si no se sabe a tiempo si un disco tiene portada, se da por hecho que sí */
const COVER_TIMEOUT_MS = 2500;

/** Como ensureArtists, pero a los nuevos les busca foto */
async function ensureArtistsWithPicture(artists: MbArtist[]): Promise<Map<string, string>> {
    const unique = [...new Map(artists.map((a) => [a.mbid, a])).values()];
    await adoptItunesArtists(unique);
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
        const values = fresh.map(({ artist: main, mbid, name, type, releaseDate, credit }) => ({
            mbid, name, type, releaseDate, credit,
            artistId: artistIds.get(main.mbid)!,
            coverUrl: covers.get(mbid) ?? null,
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
    await fillCredits('album', albums.map((a) => ({ id: ids.get(a.mbid), credit: a.credit })));
    await linkGuests('album', albums.map((a) => ({ id: ids.get(a.mbid), guests: a.guests })));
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
        credit: s.credit,
        artistId: artistIds.get(s.artist.mbid)!,
        albumId: albumIds[i],
        releaseDate: s.album.releaseDate,
    }));
    const known = await savedIds();
    const fresh = rows.filter((row) => !known.has(key(row.artistId, row.name)));
    if (fresh.length > 0) await db.insert(song).values(fresh).onConflictDoNothing({ target: song.mbid });
    const saved = fresh.length > 0 ? await savedIds() : known;
    const ids = rows.map((row) => saved.get(key(row.artistId, row.name)));
    await fillCredits('song', songs.map((s, i) => ({ id: ids[i], credit: s.credit })));
    await linkGuests('song', songs.map((s, i) => ({ id: ids[i], guests: s.guests })));
    return ids.filter((id) => id !== undefined);
}
