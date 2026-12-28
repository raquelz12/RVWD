'use server';

import { countUnread, markAllRead, markRead } from '@/lib/notifications';
import { requireUser } from '@/lib/session';

const MAX_IDS = 1000;

/** Marca como leídos los que se han visto y devuelve cuántos quedan. Sin refresh: su punto rojo sigue mientras se miran */
export async function markNotificationsRead(ids: string[], withRequests = false): Promise<number> {
    const me = await requireUser('/notifications');
    if (Array.isArray(ids) && ids.length <= MAX_IDS && ids.every((id) => typeof id === 'string')) {
        await markRead(me.id, ids, withRequests === true);
    }
    return countUnread(me.id);
}

/** Al abrir la campana: todos los que había, también los que no caben. until: la fecha ISO del más reciente */
export async function markAllNotificationsRead(until: string): Promise<number> {
    const me = await requireUser('/notifications');
    const date = new Date(typeof until === 'string' ? until : NaN);
    if (!Number.isNaN(date.getTime())) await markAllRead(me.id, date);
    return countUnread(me.id);
}
