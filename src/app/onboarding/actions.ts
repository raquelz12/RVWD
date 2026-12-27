'use server';

import { eq, inArray } from 'drizzle-orm';
import { after } from 'next/server';
import { db } from '@/db';
import { artist, artistFollow, review, user } from '@/db/schema';
import { parseReview, type ReviewInput } from '@/app/lib/reviewRules';
import { getMyReviewOf } from '@/lib/reviews';
import { requireMember } from '@/lib/session';
import { copyTopCovers, parseTopSongs, replaceTopSongs } from '@/lib/topSongs';
import { ACTION_FAILED, type ActionResult } from '@/lib/tryAction';

/** Más no se eligen a mano */
const MAX_ARTISTS = 200;

/**
 * Al llegar al final (también si se omite): sigue a los artistas elegidos, guarda el top 4, publica la primera RVW y ya no vuelve a salir
 * al entrar en el feed. Todo junto: o se guarda entero o nada
 */
export async function finishOnboarding(artistIds: string[], topSongIds: (string | null)[], firstReview: (ReviewInput & { songId: string }) | null): Promise<ActionResult> {
    const me = await requireMember('/onboarding');
    // Ya terminado (por ejemplo, en otra pestaña): no se pisa lo guardado
    if (me.onboarded) return {};
    const songs = parseTopSongs(topSongIds);
    const areArtistsValid = Array.isArray(artistIds) && artistIds.length <= MAX_ARTISTS && artistIds.every((id) => typeof id === 'string');
    if (!songs || !areArtistsValid) return { error: ACTION_FAILED };

    const content = firstReview && parseReview(firstReview);
    if (firstReview && (!content || typeof firstReview.songId !== 'string')) return { error: ACTION_FAILED };
    if (firstReview && await getMyReviewOf('cancion', firstReview.songId, me.id)) {
        return { error: 'Ya tienes una RVW de esa canción. Elige otra u omite este paso.' };
    }

    const artists = artistIds.length > 0
        ? await db.select({ artistId: artist.id }).from(artist).where(inArray(artist.id, artistIds))
        : [];
    await db.batch([
        db.update(user).set({ onboardedAt: new Date() }).where(eq(user.id, me.id)),
        ...replaceTopSongs(me.id, songs),
        // Con una canción que no existe falla el batch
        ...(firstReview && content ? [db.insert(review).values({ ...content, authorId: me.id, songId: firstReview.songId })] : []),
        ...(artists.length > 0
            ? [db.insert(artistFollow).values(artists.map((a) => ({ ...a, userId: me.id }))).onConflictDoNothing()]
            : []),
    ]);
    after(() => copyTopCovers([...songs, firstReview?.songId ?? null]));
    return {};
}
