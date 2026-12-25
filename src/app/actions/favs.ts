'use server';

import { isFavType, saveFav } from '@/lib/favs';
import { getReview } from '@/lib/reviews';
import { requireUser } from '@/lib/session';
import { ACTION_FAILED, type ActionResult } from '@/lib/tryAction';
import type { FavType } from '@/types/music';

/** Pone o quita un favorito. Sin refresh: la estrella ya ha cambiado y así no se reordena lo que se está mirando */
export async function setFav(type: FavType, itemId: string, faved: boolean): Promise<ActionResult> {
    const me = await requireUser('/feed');
    if (!isFavType(type) || typeof itemId !== 'string' || typeof faved !== 'boolean') return { error: ACTION_FAILED };
    // Una RVW, solo si puede verla
    if (faved && type === 'rvw' && !(await getReview(itemId, me.id))) return { error: ACTION_FAILED };
    await saveFav(type, itemId, me.id, faved);
    return {};
}
