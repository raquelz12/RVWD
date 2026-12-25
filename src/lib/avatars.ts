// Fotos de perfil en Vercel Blob. Solo para el servidor.
import 'server-only';
import { del, put } from '@vercel/blob';
import { AVATAR_MAX_BYTES } from '@/app/lib/accountRules';

/** Sin el almacén conectado (ver .env.example) no se enseña el botón de cambiar la foto */
export const canStoreAvatars = () => !!(process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID);

/** El navegador siempre manda un JPEG (src/lib/resizeAvatar.ts); se mira el contenido, no lo que diga el archivo */
export async function isValidAvatar(file: File): Promise<boolean> {
    if (file.size === 0 || file.size > AVATAR_MAX_BYTES) return false;
    const [a, b, c] = new Uint8Array(await file.slice(0, 3).arrayBuffer());
    return a === 0xff && b === 0xd8 && c === 0xff;
}

/** Sube la foto y devuelve su URL. Cada una lleva un nombre distinto: así el navegador no enseña la anterior */
export async function uploadAvatar(file: File): Promise<string> {
    const { url } = await put(`avatars/${crypto.randomUUID()}.jpg`, file, { access: 'public', contentType: 'image/jpeg' });
    return url;
}

/** Borra una foto que ya no se usa. Si falla, solo queda un archivo suelto: no se estropea lo que se estaba haciendo */
export async function deleteAvatar(url: string | null): Promise<void> {
    if (!url) return;
    try {
        await del(url);
    } catch (error) {
        console.error('No se ha podido borrar una foto de perfil antigua', error);
    }
}
