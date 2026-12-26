// Lo que enseñan las páginas de artista, álbum y canción. Sale de nuestra base de datos; lo que falta se trae
// de MusicBrainz la primera vez que se abre. Solo para el servidor.
import 'server-only';
import { cache } from 'react';
import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { db } from '@/db';
import { album, albumSong, artist, artistFollow, song } from '@/db/schema';
import type { Album, AlbumSummary, Artist, ArtistSummary, MediaType, Song, SongSummary } from '@/types/music';
import { artistPicture, toArtistPictureUrl } from './catalog/artistPicture';
import { toCoverUrl } from './catalog/coverUrl';
import { MusicBrainzBusyError } from './catalog/musicbrainz';
import { syncAlbumSongs, syncArtistAlbums } from './catalog/store';
import { isUniqueAlbum } from './catalog/uniqueAlbum';
import { hasFav } from './favs';
import { COUNTED, getTopReviews } from './reviews';
import { getSessionUser } from './session';

/** Los carruseles tienen 4 letras (Я V W D) */
const TOP = 4;

// Nota media (null si no hay RVWs) y contadores. Los nombres de tabla van a mano: dentro de una subconsulta,
// Drizzle escribiría solo "id" y Postgres entendería el de la tabla de dentro
const average = (column: string, owner: string) => sql<number | null>`(
    select round(avg(r.score), 1)::float from review r
    where r.${sql.raw(column)} = ${sql.raw(owner)}.id and ${sql.raw(COUNTED)}
)`;
const reviewCount = (column: string, owner: string) => sql<number>`(
    select count(*)::int from review r where r.${sql.raw(column)} = ${sql.raw(owner)}.id and ${sql.raw(COUNTED)}
)`;
const countIn = (table: string, column: string, owner: string) => sql<number>`(
    select count(*)::int from ${sql.raw(table)} x where x.${sql.raw(column)} = ${sql.raw(owner)}.id
)`;

const albumScore = average('album_id', 'album');
const songScore = average('song_id', 'song');

const toArtistSummary = (row: { id: string; name: string; pictureUrl: string | null }): ArtistSummary => ({
    id: row.id,
    name: row.name,
    pictureUrl: toArtistPictureUrl(row.pictureUrl),
});

/** Las RVWs destacadas que puede ver quien mira la ficha */
async function getTopRvws(type: MediaType, id: string) {
    const viewer = await getSessionUser();
    return getTopReviews(type, id, viewer?.id ?? null, TOP);
}

const getIsFaved = async (type: MediaType, id: string) => hasFav(type, id, (await getSessionUser())?.id ?? null);

/** Si quien mira sigue a ese artista y si ha pedido avisos */
async function getArtistFollow(artistId: string) {
    const viewer = await getSessionUser();
    const [row] = viewer
        ? await db.select({ notify: artistFollow.notify }).from(artistFollow)
            .where(and(eq(artistFollow.userId, viewer.id), eq(artistFollow.artistId, artistId)))
        : [];
    return { isFollowed: !!row, notify: row?.notify ?? false };
}

/** Si MusicBrainz no contesta, se enseña lo que haya y se volverá a intentar en la próxima visita */
async function trySync(sync: () => Promise<unknown>): Promise<boolean> {
    try {
        await sync();
        return true;
    } catch (error) {
        if (!(error instanceof MusicBrainzBusyError)) console.error('No se ha podido completar el catálogo', error);
        return false;
    }
}

async function getTopAlbums(owner: ArtistSummary, types: ('album' | 'ep' | 'single')[]): Promise<AlbumSummary[]> {
    const rows = await db
        .select({
            id: album.id,
            type: album.type,
            name: album.name,
            coverUrl: album.coverUrl,
            releaseDate: album.releaseDate,
            score: albumScore,
        })
        .from(album)
        .where(and(eq(album.artistId, owner.id), inArray(album.type, types), isUniqueAlbum))
        .orderBy(sql`${albumScore} desc nulls last`, sql`${album.releaseDate} desc nulls last`)
        .limit(TOP);
    return rows.map((row) => ({ ...row, coverUrl: toCoverUrl(row.coverUrl), artist: owner }));
}

async function getTopSongs(owner: ArtistSummary): Promise<SongSummary[]> {
    const rows = await db
        .select({ id: song.id, name: song.name, coverUrl: album.coverUrl, score: songScore })
        .from(song)
        .leftJoin(album, eq(album.id, song.albumId))
        .leftJoin(albumSong, and(eq(albumSong.albumId, song.albumId), eq(albumSong.songId, song.id)))
        .where(eq(song.artistId, owner.id))
        .orderBy(sql`${songScore} desc nulls last`, sql`${song.releaseDate} desc nulls last`, asc(albumSong.position))
        .limit(TOP);
    return rows.map((row) => ({ ...row, coverUrl: toCoverUrl(row.coverUrl), artist: owner }));
}

export const getArtistDetails = cache(async (id: string): Promise<Artist | null> => {
    const [row] = await db
        .select({
            id: artist.id,
            mbid: artist.mbid,
            name: artist.name,
            pictureUrl: artistPicture,
            pictureCredit: artist.pictureCredit,
            albumsSyncedAt: artist.albumsSyncedAt,
            score: average('artist_id', 'artist'),
            followers: countIn('artist_follow', 'artist_id', 'artist'),
            favs: countIn('fav_artist', 'artist_id', 'artist'),
            rvws: reviewCount('artist_id', 'artist'),
        })
        .from(artist)
        .where(eq(artist.id, id));
    if (!row) return null;
    if (!row.albumsSyncedAt) await trySync(() => syncArtistAlbums([row]));

    const summary = toArtistSummary(row);
    const [albums, singles, songs, [picture], topRvws, isFaved, follow] = await Promise.all([
        getTopAlbums(summary, ['album', 'ep']),
        getTopAlbums(summary, ['single']),
        getTopSongs(summary),
        // Aparte y no arriba: sin foto se enseña una portada, y sus discos pueden acabar de llegar
        db.select({ url: artistPicture }).from(artist).where(eq(artist.id, id)),
        getTopRvws('artista', id),
        getIsFaved('artista', id),
        getArtistFollow(id),
    ]);
    return {
        id: row.id,
        name: row.name,
        pictureUrl: toArtistPictureUrl(picture?.url),
        pictureCredit: row.pictureCredit,
        score: row.score,
        stats: { followers: row.followers, favs: row.favs, rvws: row.rvws },
        albums,
        singles,
        songs,
        viewer: { isFaved, ...follow },
        topRvws,
    };
});

/** Trae las canciones del último disco de un artista del que todavía no hay ninguna. Para después de contestar */
export async function warmArtistSongs(artistId: string): Promise<void> {
    const [latest] = await db
        .select({ id: album.id, mbid: album.mbid, releaseDate: album.releaseDate })
        .from(album)
        .where(and(eq(album.artistId, artistId), isNull(album.songsSyncedAt)))
        // Un single solo si no tiene discos
        .orderBy(sql`${album.type} = 'single'`, sql`${album.releaseDate} desc nulls last`)
        .limit(1);
    if (latest) await trySync(() => syncAlbumSongs(latest));
}

export const getAlbumDetails = cache(async (id: string): Promise<Album | null> => {
    const [row] = await db
        .select({
            id: album.id,
            mbid: album.mbid,
            name: album.name,
            coverUrl: album.coverUrl,
            releaseDate: album.releaseDate,
            songsSyncedAt: album.songsSyncedAt,
            score: albumScore,
            favs: countIn('fav_album', 'album_id', 'album'),
            rvws: reviewCount('album_id', 'album'),
            artist: { id: artist.id, name: artist.name, pictureUrl: artistPicture },
        })
        .from(album)
        .innerJoin(artist, eq(artist.id, album.artistId))
        .where(eq(album.id, id));
    if (!row) return null;
    const hasSongs = !!row.songsSyncedAt || (await trySync(() => syncAlbumSongs(row)));

    const songs = await db
        .select({
            id: song.id,
            name: song.name,
            durationMs: song.durationMs,
            score: songScore,
            artist: { id: artist.id, name: artist.name, pictureUrl: artistPicture },
        })
        .from(albumSong)
        .innerJoin(song, eq(song.id, albumSong.songId))
        .innerJoin(artist, eq(artist.id, song.artistId))
        .where(eq(albumSong.albumId, id))
        .orderBy(asc(albumSong.position));
    const coverUrl = toCoverUrl(row.coverUrl);
    return {
        id: row.id,
        name: row.name,
        coverUrl,
        releaseDate: row.releaseDate,
        score: row.score,
        stats: {
            minutes: Math.round(songs.reduce((total, s) => total + (s.durationMs ?? 0), 0) / 60_000),
            favs: row.favs,
            rvws: row.rvws,
        },
        artist: toArtistSummary(row.artist),
        songs: songs.map((s) => ({ id: s.id, name: s.name, coverUrl, score: s.score, durationMs: s.durationMs, artist: toArtistSummary(s.artist) })),
        songsUnavailable: !hasSongs,
        viewer: { isFaved: await getIsFaved('album', id) },
        topRvws: await getTopRvws('album', id),
    };
});

export const getSongDetails = cache(async (id: string): Promise<Song | null> => {
    const [row] = await db
        .select({
            id: song.id,
            name: song.name,
            durationMs: song.durationMs,
            releaseDate: song.releaseDate,
            score: songScore,
            favs: countIn('fav_song', 'song_id', 'song'),
            rvws: reviewCount('song_id', 'song'),
            artist: { id: artist.id, name: artist.name, pictureUrl: artistPicture },
            album: { id: album.id, type: album.type, name: album.name, coverUrl: album.coverUrl, releaseDate: album.releaseDate },
            albumScore,
        })
        .from(song)
        .innerJoin(artist, eq(artist.id, song.artistId))
        .leftJoin(album, eq(album.id, song.albumId))
        .where(eq(song.id, id));
    if (!row) return null;
    const summary = toArtistSummary(row.artist);
    const coverUrl = toCoverUrl(row.album?.coverUrl);
    return {
        id: row.id,
        name: row.name,
        coverUrl,
        releaseDate: row.releaseDate,
        score: row.score,
        stats: { minutes: Math.round((row.durationMs ?? 0) / 6_000) / 10, favs: row.favs, rvws: row.rvws },
        artist: summary,
        album: row.album && { ...row.album, coverUrl, score: row.albumScore, artist: summary },
        viewer: { isFaved: await getIsFaved('cancion', id) },
        topRvws: await getTopRvws('cancion', id),
    };
});
