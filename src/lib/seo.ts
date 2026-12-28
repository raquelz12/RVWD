// Título, descripción e imagen de cada página para Google y para las vistas previas al compartir. Solo para el servidor.
import 'server-only';
import { cache } from 'react';
import type { Metadata } from 'next';
import { eq, sql } from 'drizzle-orm';
import { mediaHref } from '@/app/lib/reviewCard';
import { slugFromParam } from '@/app/lib/users';
import { db } from '@/db';
import { album, artist, song } from '@/db/schema';
import type { MediaType } from '@/types/music';
import { artistPicture } from './catalog/artistPicture';
import { toCoverUrl } from './catalog/coverUrl';
import { getReview } from './reviews';
import { getSessionUser } from './session';

/** La dirección de la web, sin barra al final. Cambia sola con BETTER_AUTH_URL */
export const SITE_URL = (process.env.BETTER_AUTH_URL || 'http://localhost:3000').replace(/\/$/, '');

/** No sale en Google */
export const NO_INDEX: Metadata['robots'] = { index: false };

const DESCRIPTION_LENGTH = 160;

const shorten = (text: string) => {
    const line = text.replace(/\s+/g, ' ').trim();
    return line.length > DESCRIPTION_LENGTH ? `${line.slice(0, DESCRIPTION_LENGTH - 1).trimEnd()}…` : line;
};

/** Al definir openGraph se pierde lo del layout, también la imagen: si no hay portada, la del logo (src/app/opengraph-image.tsx) */
function shareable({ title, description, path, image, type }: { title: string; description: string; path: string; image: string; type: 'website' | 'article' }): Metadata {
    // Las de por defecto son SVG, y en las vistas previas no se ven
    const hasCover = !image.endsWith('.svg');
    return {
        title,
        description,
        // Sin lo que lleve detrás de "?": es la misma página
        alternates: { canonical: path },
        openGraph: { siteName: 'RVWD', locale: 'es_ES', type, title, description, url: path, images: [hasCover ? image : '/opengraph-image'] },
        twitter: { card: hasCover ? 'summary' : 'summary_large_image' },
    };
}

const findMedia = cache(async (type: MediaType, id: string) => {
    if (type === 'artista') {
        const [row] = await db.select({ name: artist.name, image: artistPicture }).from(artist).where(eq(artist.id, id));
        return row && { ...row, by: null };
    }
    const [row] = type === 'album'
        ? await db.select({ name: album.name, by: sql<string>`coalesce(${album.credit}, ${artist.name})`, image: album.coverUrl }).from(album)
            .innerJoin(artist, eq(artist.id, album.artistId)).where(eq(album.id, id))
        : await db.select({ name: song.name, by: sql<string>`coalesce(${song.credit}, ${artist.name})`, image: sql<string | null>`${album.coverUrl}` }).from(song)
            .innerJoin(artist, eq(artist.id, song.artistId))
            .leftJoin(album, eq(album.id, song.albumId)).where(eq(song.id, id));
    return row;
});

export async function mediaMetadata(type: MediaType, id: string): Promise<Metadata> {
    const media = await findMedia(type, id);
    if (!media) return { title: 'No encontrado', robots: NO_INDEX };
    const title = media.by ? `${media.name}, de ${media.by}` : media.name;
    return shareable({ title, description: `Nota media y reseñas de ${title} en RVWD.`, path: mediaHref(type, id), image: toCoverUrl(media.image), type: 'website' });
}

/** Siempre como si se mirara sin sesión: de una RVW que no es pública no sale nada, ni siquiera a quien puede verla */
export async function reviewMetadata(id: string): Promise<Metadata> {
    const review = await getReview(id, null);
    if (!review) return { title: 'RVW', robots: NO_INDEX };
    const { target, author } = review;
    const music = target.artistNames ? `${target.name}, de ${target.artistNames}` : target.name;
    return shareable({
        title: `${review.title}: RVW de ${music}`,
        description: shorten(`${author ? `@${author.username}` : 'Un usuario eliminado'} le pone un ${review.score}. ${review.text}`),
        path: `/reviews/${id}`,
        image: target.imageUrl,
        type: 'article',
    });
}

/** Los perfiles no salen en Google. El título, de la propia dirección: no dice si la cuenta existe */
export const userMetadata = (prefix = '') => async ({ params }: { params: Promise<{ username: string }> }): Promise<Metadata> =>
    ({ title: `${prefix}@${slugFromParam((await params).username)}`, robots: NO_INDEX });

/** Las del panel. A quien no es admin, como cualquier página que no existe */
export const adminMetadata = (title: string) => async (): Promise<Metadata> =>
    ({ title: (await getSessionUser())?.isAdmin ? `${title} · Admin` : 'Página no encontrada', robots: NO_INDEX });
