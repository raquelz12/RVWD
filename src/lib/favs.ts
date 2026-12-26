// Los favoritos de cada usuario. Solo para el servidor.
import 'server-only';
import { sql } from 'drizzle-orm';
import { db } from '@/db';
import { favAlbum, favArtist, favComment, favReview, favSong } from '@/db/schema';
import type { FavType } from '@/types/music';

/** Cada tipo tiene su tabla */
const TABLES = {
    artista: { table: favArtist, item: sql.identifier('artist_id') },
    album: { table: favAlbum, item: sql.identifier('album_id') },
    cancion: { table: favSong, item: sql.identifier('song_id') },
    rvw: { table: favReview, item: sql.identifier('review_id') },
    comentario: { table: favComment, item: sql.identifier('comment_id') },
};

export const isFavType = (value: unknown): value is FavType => typeof value === 'string' && Object.hasOwn(TABLES, value);

export async function hasFav(type: FavType, itemId: string, userId: string | null): Promise<boolean> {
    if (!userId) return false;
    const { table, item } = TABLES[type];
    const { rows } = await db.execute(sql`select 1 from ${table} where user_id = ${userId} and ${item} = ${itemId}`);
    return rows.length > 0;
}

/** Si ya está como se pide, no pasa nada. Falla si lo marcado no existe */
export async function saveFav(type: FavType, itemId: string, userId: string, faved: boolean): Promise<void> {
    const { table, item } = TABLES[type];
    await db.execute(faved
        ? sql`insert into ${table} (user_id, ${item}) values (${userId}, ${itemId}) on conflict do nothing`
        : sql`delete from ${table} where user_id = ${userId} and ${item} = ${itemId}`);
}
