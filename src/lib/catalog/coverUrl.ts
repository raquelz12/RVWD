// Qué portada se enseña. Solo para el servidor.
import 'server-only';

/** Si Vercel bloquea Blob por pasarse del plan, con ORIGINAL_COVERS=1 se enseñan las portadas de Cover Art Archive */
export const showOriginalCovers = process.env.ORIGINAL_COVERS === '1';

/** La copia de Blob se llama como el disco en MusicBrainz (src/lib/catalog/coverCopies.ts) */
const COPY = /\/covers\/\d{4}-\d{2}\/([0-9a-f-]{36})\.(?:jpg|png)$/;

/** La portada guardada (o la de por defecto si no tiene) */
export function toCoverUrl(saved: string | null | undefined): string {
    if (!saved) return '/default-cover.svg';
    const mbid = showOriginalCovers ? COPY.exec(saved)?.[1] : undefined;
    return mbid ? `https://coverartarchive.org/release-group/${mbid}/front-500` : saved;
}
