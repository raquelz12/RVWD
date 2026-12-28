// Fotos de perfil en Vercel Blob. Solo para el servidor.
import 'server-only';
import { del, put } from '@vercel/blob';
import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import { AVATAR_MAX_BYTES } from '@/app/lib/accountRules';
import { db } from '@/db';
import { user } from '@/db/schema';

/** Sin el almacén conectado (ver .env.example) no se enseña el botón de cambiar la foto */
export const canStoreAvatars = () => !!(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);

/** Como la deja el navegador (src/lib/resizeAvatar.ts) */
const SIZE = 512;
/** Una imagen enorme puede pesar muy poco: por encima de esto no se abre */
const MAX_PIXELS = 4096 * 4096;

/**
 * Vuelve a dibujar la foto; null si no es un JPEG de verdad. El navegador ya la manda así, pero a la acción se le puede
 * mandar cualquier archivo: de este solo queda la imagen, sin nada escondido
 */
export async function cleanAvatar(file: File): Promise<Buffer | null> {
    if (file.size === 0 || file.size > AVATAR_MAX_BYTES) return null;
    try {
        const image = sharp(await file.arrayBuffer(), { limitInputPixels: MAX_PIXELS });
        if ((await image.metadata()).format !== 'jpeg') return null;
        return await image.autoOrient().resize(SIZE, SIZE).jpeg({ quality: 90 }).toBuffer();
    } catch {
        return null;
    }
}

/** Sube la foto y devuelve su URL. Cada una lleva un nombre distinto: así el navegador no enseña la anterior */
export async function uploadAvatar(photo: Buffer): Promise<string> {
    const { url } = await put(`avatars/${crypto.randomUUID()}.jpg`, photo, { access: 'public', contentType: 'image/jpeg' });
    return url;
}

/** Las que pone uploadAvatar. Ni portadas ni otra forma de escribir la misma dirección */
const OUR_AVATAR = /^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\/avatars\/[0-9a-f-]{36}\.jpg$/;

/** Borra una foto cuando su cuenta ya no la tiene. Si es de otra cuenta o no la hemos subido nosotros, no se toca. Si falla, solo queda un archivo suelto: no se estropea lo que se estaba haciendo */
export async function deleteAvatar(url: string | null): Promise<void> {
    if (!url || !OUR_AVATAR.test(url)) return;
    try {
        if ((await db.$count(user, eq(user.image, url))) > 0) return;
        await del(url);
    } catch (error) {
        console.error('No se ha podido borrar una foto de perfil antigua', error);
    }
}
