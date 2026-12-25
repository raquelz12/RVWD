// El top 4 del perfil. Solo para el servidor.
import 'server-only';
import { eq, inArray } from 'drizzle-orm';
import { db } from '@/db';
import { album, artist, song, topSong } from '@/db/schema';
import type { MusicPick } from '@/types/music';
import { copyCovers } from './catalog/coverCopies';
import { toCoverUrl } from './catalog/coverUrl';

export const TOP_SIZE = 4;
export const EMPTY_TOP: null[] = Array(TOP_SIZE).fill(null);

/** Siempre 4 huecos; null = vacío */
export async function getTopSongs(userId: string): Promise<(MusicPick | null)[]> {
    const rows = await db
        .select({ position: topSong.position, id: song.id, title: song.name, subtitle: artist.name, imageUrl: album.coverUrl })
        .from(topSong)
        .innerJoin(song, eq(song.id, topSong.songId))
        .innerJoin(artist, eq(artist.id, song.artistId))
        .leftJoin(album, eq(album.id, song.albumId))
        .where(eq(topSong.userId, userId));
    return Array.from({ length: TOP_SIZE }, (_, i) => {
        const row = rows.find((r) => r.position === i + 1);
        return row ? { id: row.id, title: row.title, subtitle: row.subtitle, imageUrl: toCoverUrl(row.imageUrl) } : null;
    });
}

/** Lo que manda el navegador: 4 huecos con el id de la canción o null, sin repetidas. Si no vale, null */
export function parseTopSongs(value: unknown): (string | null)[] | null {
    if (!Array.isArray(value) || value.length !== TOP_SIZE) return null;
    if (!value.every((id) => id === null || (typeof id === 'string' && id !== ''))) return null;
    const ids = value.filter((id) => id !== null);
    return new Set(ids).size === ids.length ? value : null;
}

/** Consultas que cambian el top entero, para meterlas en un db.batch. Con una canción que no existe falla el batch */
export function replaceTopSongs(userId: string, songIds: (string | null)[]) {
    const rows = songIds.flatMap((songId, i) => (songId ? [{ userId, songId, position: i + 1 }] : []));
    return [
        db.delete(topSong).where(eq(topSong.userId, userId)),
        ...(rows.length > 0 ? [db.insert(topSong).values(rows)] : []),
    ];
}

/** Las portadas del top se ven mucho: se copian a Blob. Para después de contestar */
export async function copyTopCovers(songIds: (string | null)[]): Promise<void> {
    const ids = songIds.filter((id) => id !== null);
    if (ids.length === 0) return;
    const rows = await db.select({ albumId: song.albumId }).from(song).where(inArray(song.id, ids));
    await copyCovers([...new Set(rows.flatMap((row) => row.albumId ?? []))]);
}
