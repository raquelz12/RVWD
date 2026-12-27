'use server';

// Comentar, responder, editar y eliminar
import { and, eq } from 'drizzle-orm';
import { refresh } from 'next/cache';
import { after } from 'next/server';
import { db } from '@/db';
import { comment } from '@/db/schema';
import { parseComment } from '@/app/lib/commentRules';
import { checkBannedWords } from '@/lib/autoModeration';
import { findComment } from '@/lib/comments';
import { notify } from '@/lib/notifications';
import { canUserDo, TOO_MANY } from '@/lib/rateLimit';
import { getReview } from '@/lib/reviews';
import { requireUser } from '@/lib/session';
import { suspensionError } from '@/lib/suspension';
import { ACTION_FAILED, type ActionResult } from '@/lib/tryAction';

const GONE = 'Este comentario ya no está disponible. Vuelve a cargar la página.';

/** replyToId: el comentario al que se responde. Si ya es una respuesta, la nueva va al mismo hilo */
export async function addComment(reviewId: string, value: string, replyToId: string | null): Promise<ActionResult> {
    const me = await requireUser('/feed');
    const suspended = suspensionError(me);
    if (suspended) return { error: suspended };
    const text = parseComment(value);
    if (!text || typeof reviewId !== 'string' || (replyToId !== null && typeof replyToId !== 'string')) return { error: ACTION_FAILED };
    if (!(await canUserDo('publish', me.id))) return { error: TOO_MANY };
    // Solo quien puede ver la RVW
    const review = await getReview(reviewId, me.id);
    if (!review) return { error: ACTION_FAILED };
    const target = replyToId ? await findComment(replyToId, me.id) : null;
    if (replyToId && target?.reviewId !== reviewId) return { error: GONE };

    const [created] = await db
        .insert(comment)
        .values({ reviewId, authorId: me.id, parentId: target?.rootId ?? null, text })
        .returning({ id: comment.id });
    after(async () => {
        const about = { actorId: me.id, reviewId, commentId: created.id };
        if (target) await notify({ ...about, userId: target.authorId, type: 'respuesta' });
        // A quien ya se avisa de la respuesta no se le avisa dos veces
        if (review.author?.id !== target?.authorId) await notify({ ...about, userId: review.author?.id, type: 'comentario' });
        await checkBannedWords('comentario', created.id);
    });
    refresh();
    return {};
}

/** Solo los propios que siguen publicados */
const isMine = (commentId: string, userId: string) =>
    and(eq(comment.id, commentId), eq(comment.authorId, userId), eq(comment.status, 'publicada'));

export async function updateComment(commentId: string, value: string): Promise<ActionResult> {
    const me = await requireUser('/feed');
    const suspended = suspensionError(me);
    if (suspended) return { error: suspended };
    const text = parseComment(value);
    if (!text || typeof commentId !== 'string') return { error: ACTION_FAILED };
    if (!(await canUserDo('publish', me.id))) return { error: TOO_MANY };
    const updated = await db
        .update(comment)
        .set({ text, editedAt: new Date() })
        .where(isMine(commentId, me.id))
        .returning({ id: comment.id });
    if (updated.length === 0) return { error: GONE };
    after(() => checkBannedWords('comentario', commentId));
    refresh();
    return {};
}

/** Deja de verse, pero la fila se queda como "eliminada" para moderación */
export async function deleteComment(commentId: string): Promise<ActionResult> {
    const me = await requireUser('/feed');
    if (typeof commentId !== 'string') return { error: ACTION_FAILED };
    const deleted = await db
        .update(comment)
        .set({ status: 'eliminada', deletedAt: new Date(), deletedByAuthor: true })
        .where(isMine(commentId, me.id))
        .returning({ id: comment.id });
    if (deleted.length === 0) return { error: GONE };
    refresh();
    return {};
}
