'use server';

// Publicar, editar y eliminar RVWs
import { and, eq } from 'drizzle-orm';
import { refresh } from 'next/cache';
import { after } from 'next/server';
import { db } from '@/db';
import { album, artist, review, song } from '@/db/schema';
import { toEditable } from '@/app/lib/reviewCard';
import { parseReview, type EditableReview, type ReviewInput } from '@/app/lib/reviewRules';
import { checkBannedWords } from '@/lib/autoModeration';
import { copyCovers } from '@/lib/catalog/coverCopies';
import { canUserDo, TOO_MANY } from '@/lib/rateLimit';
import { getMyReviewOf } from '@/lib/reviews';
import { requireUser } from '@/lib/session';
import { suspensionError } from '@/lib/suspension';
import { ACTION_FAILED, type ActionResult } from '@/lib/tryAction';
import type { MediaType } from '@/types/music';

const GONE = 'Esta RVW ya no se puede cambiar. Vuelve a cargar la página.';

const isTarget = (type: unknown, id: unknown): type is MediaType =>
    (type === 'artista' || type === 'album' || type === 'cancion') && typeof id === 'string' && id !== '';

/** Tu RVW de esa música, para ofrecer editarla en vez de escribir otra */
export async function findMyReview(type: MediaType, targetId: string): Promise<EditableReview | null> {
    const me = await requireUser('/feed');
    if (!isTarget(type, targetId)) return null;
    const found = await getMyReviewOf(type, targetId, me.id);
    return found && toEditable(found);
}

export async function publishReview(type: MediaType, targetId: string, input: ReviewInput): Promise<ActionResult & { id?: string }> {
    const me = await requireUser('/feed');
    if (me.isAdmin) return { error: 'Con una cuenta de admin no se pueden publicar RVWs.' };
    const suspended = suspensionError(me);
    if (suspended) return { error: suspended };
    const content = parseReview(input);
    if (!content || !isTarget(type, targetId)) return { error: ACTION_FAILED };
    if (!(await canUserDo('publish', me.id))) return { error: TOO_MANY };

    // El disco cuya portada se va a enseñar
    let coverAlbumId: string | null = null;
    if (type === 'cancion') {
        const [found] = await db.select({ albumId: song.albumId }).from(song).where(eq(song.id, targetId));
        if (!found) return { error: ACTION_FAILED };
        coverAlbumId = found.albumId;
    } else {
        const table = type === 'album' ? album : artist;
        const [found] = await db.select({ id: table.id }).from(table).where(eq(table.id, targetId));
        if (!found) return { error: ACTION_FAILED };
        if (type === 'album') coverAlbumId = targetId;
    }

    const [created] = await db
        .insert(review)
        .values({
            ...content,
            authorId: me.id,
            artistId: type === 'artista' ? targetId : null,
            albumId: type === 'album' ? targetId : null,
            songId: type === 'cancion' ? targetId : null,
        })
        // Una por persona y elemento: lo asegura la base de datos aunque se pulse dos veces
        .onConflictDoNothing()
        .returning({ id: review.id });
    if (!created) {
        // Una oculta por un admin también cuenta, y desde el perfil no se ve
        const isVisible = await getMyReviewOf(type, targetId, me.id);
        return {
            error: isVisible
                ? 'Ya tienes una RVW de esto. Puedes editarla desde tu perfil.'
                : 'Ya tienes una RVW de esto, pero la hemos ocultado por incumplir las normas. Puedes reclamar desde Contacto.',
        };
    }

    after(() => checkBannedWords('rvw', created.id));
    if (coverAlbumId) {
        const id = coverAlbumId;
        after(() => copyCovers([id]));
    }
    refresh();
    return { id: created.id };
}

/** Solo las propias que siguen publicadas */
const isMine = (reviewId: string, userId: string) =>
    and(eq(review.id, reviewId), eq(review.authorId, userId), eq(review.status, 'publicada'));

export async function updateReview(reviewId: string, input: ReviewInput): Promise<ActionResult> {
    const me = await requireUser('/profile/reviews');
    const suspended = suspensionError(me);
    if (suspended) return { error: suspended };
    const content = parseReview(input);
    if (!content || typeof reviewId !== 'string') return { error: ACTION_FAILED };
    if (!(await canUserDo('publish', me.id))) return { error: TOO_MANY };
    const updated = await db
        .update(review)
        .set({ ...content, editedAt: new Date() })
        .where(isMine(reviewId, me.id))
        .returning({ id: review.id });
    if (updated.length === 0) return { error: GONE };
    after(() => checkBannedWords('rvw', reviewId));
    refresh();
    return {};
}

/** Deja de verse, pero la fila se queda como "eliminada" para moderación */
export async function deleteReview(reviewId: string): Promise<ActionResult> {
    const me = await requireUser('/profile/reviews');
    if (typeof reviewId !== 'string') return { error: ACTION_FAILED };
    const deleted = await db
        .update(review)
        .set({ status: 'eliminada', deletedAt: new Date(), deletedByAuthor: true })
        .where(isMine(reviewId, me.id))
        .returning({ id: review.id });
    // Sin refresh: si se elimina desde su propia página, antes hay que salir de ella (DeleteReviewModal)
    return deleted.length > 0 ? {} : { error: GONE };
}
