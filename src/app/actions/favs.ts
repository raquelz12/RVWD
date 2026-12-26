'use server';

import { after } from 'next/server';
import { findComment } from '@/lib/comments';
import { isFavType, saveFav } from '@/lib/favs';
import { forgetNotification, notify } from '@/lib/notifications';
import { getReview } from '@/lib/reviews';
import { requireUser } from '@/lib/session';
import { ACTION_FAILED, type ActionResult } from '@/lib/tryAction';
import type { FavType } from '@/types/music';

/** Pone o quita un favorito. Sin refresh: la estrella ya ha cambiado y así no se reordena lo que se está mirando */
export async function setFav(type: FavType, itemId: string, faved: boolean): Promise<ActionResult> {
    const me = await requireUser('/feed');
    if (!isFavType(type) || typeof itemId !== 'string' || typeof faved !== 'boolean') return { error: ACTION_FAILED };
    if (!faved) {
        await saveFav(type, itemId, me.id, false);
        if (type === 'rvw') after(() => forgetNotification({ actorId: me.id, type: 'fav_review', reviewId: itemId }));
        if (type === 'comentario') after(() => forgetNotification({ actorId: me.id, type: 'fav_comentario', commentId: itemId }));
        return {};
    }
    // Una RVW o un comentario, solo si puede verlos
    if (type === 'rvw') {
        const review = await getReview(itemId, me.id);
        if (!review) return { error: ACTION_FAILED };
        await saveFav(type, itemId, me.id, true);
        after(() => notify({ userId: review.author?.id, actorId: me.id, type: 'fav_review', reviewId: itemId }));
    } else if (type === 'comentario') {
        const comment = await findComment(itemId, me.id);
        if (!comment) return { error: ACTION_FAILED };
        await saveFav(type, itemId, me.id, true);
        after(() => notify({ userId: comment.authorId, actorId: me.id, type: 'fav_comentario', reviewId: comment.reviewId, commentId: itemId }));
    } else {
        await saveFav(type, itemId, me.id, true);
    }
    return {};
}
