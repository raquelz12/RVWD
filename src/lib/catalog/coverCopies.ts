// Copia en Vercel Blob las portadas que se ven: el servidor de Cover Art Archive tarda varios segundos.
// Solo para el servidor.
import 'server-only';
import { put } from '@vercel/blob';
import { and, eq, inArray, like, sql } from 'drizzle-orm';
import { db } from '@/db';
import { album } from '@/db/schema';
import { canStoreAvatars } from '@/lib/avatars';
import { showOriginalCovers } from './coverUrl';
import { apiFetch } from './http';

/**
 * El plan gratuito de Blob admite 2.000 subidas al mes y, si se pasa, se queda 30 días sin funcionar
 * (también las fotos de perfil). Por eso no se copian todas de golpe y se para mucho antes
 */
const MAX_COPIES_PER_MONTH = 1000;
const MAX_BYTES = 2 * 1024 * 1024;

/** Copia las portadas de esos discos que aún no lo estén. Si algo falla, se sigue viendo la original */
export async function copyCovers(albumIds: string[]): Promise<void> {
    // Mismo almacén que las fotos de perfil
    if (albumIds.length === 0 || showOriginalCovers || !canStoreAvatars()) return;
    try {
        const pending = await db
            .select({ id: album.id, mbid: album.mbid, coverUrl: album.coverUrl })
            .from(album)
            .where(and(inArray(album.id, albumIds), like(album.coverUrl, 'https://coverartarchive.org/%')));
        if (pending.length === 0) return;

        // El mes va en la ruta: así se cuentan sin guardar nada más
        const folder = `covers/${new Date().toISOString().slice(0, 7)}`;
        const [{ copied }] = await db
            .select({ copied: sql<number>`count(*)::int` })
            .from(album)
            .where(like(album.coverUrl, `%/${folder}/%`));
        const allowed = pending.slice(0, Math.max(0, MAX_COPIES_PER_MONTH - copied));
        await Promise.all(allowed.map((row) => copyCover(row, folder)));
    } catch (error) {
        console.error('No se han podido copiar las portadas', error);
    }
}

async function copyCover({ id, mbid, coverUrl }: { id: string; mbid: string | null; coverUrl: string | null }, folder: string): Promise<void> {
    if (!coverUrl || !mbid) return;
    try {
        const response = await apiFetch(coverUrl);
        const type = response.headers.get('content-type') ?? '';
        if (!response.ok || !/^image\/(jpeg|png)/.test(type)) return;
        const image = await response.arrayBuffer();
        if (image.byteLength === 0 || image.byteLength > MAX_BYTES) return;
        const { url } = await put(`${folder}/${mbid}.${type.startsWith('image/png') ? 'png' : 'jpg'}`, image, {
            access: 'public',
            contentType: type,
            // Si dos visitas la copian a la vez, queda un solo archivo
            addRandomSuffix: false,
            allowOverwrite: true,
            cacheControlMaxAge: 365 * 24 * 60 * 60,
        });
        await db.update(album).set({ coverUrl: url }).where(eq(album.id, id));
    } catch (error) {
        console.error('No se ha podido copiar una portada', error);
    }
}
