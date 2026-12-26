'use server';

// Seguir a personas y a artistas
import { and, eq } from 'drizzle-orm';
import { refresh } from 'next/cache';
import { after } from 'next/server';
import { db } from '@/db';
import { artistFollow, follow } from '@/db/schema';
import { forgetNotification, notify } from '@/lib/notifications';
import { requireUser } from '@/lib/session';
import { ACTION_FAILED, type ActionResult } from '@/lib/tryAction';
import { findFollowable } from '@/lib/users';

const followOf = (followerId: string, followingId: string) =>
    and(eq(follow.followerId, followerId), eq(follow.followingId, followingId));

/** Una cuenta privada tiene que aceptarlo: queda como solicitud */
export async function followUser(userId: string): Promise<ActionResult> {
    const me = await requireUser('/feed');
    const target = typeof userId === 'string' ? await findFollowable(userId, me.id) : null;
    if (!target) return { error: ACTION_FAILED };
    const created = await db
        .insert(follow)
        .values({ followerId: me.id, followingId: userId, status: target.isPrivate ? 'pendiente' : 'aceptada' })
        .onConflictDoNothing()
        .returning({ id: follow.followingId });
    if (created.length > 0) {
        after(() => notify({ userId, actorId: me.id, type: target.isPrivate ? 'solicitud' : 'nuevo_seguidor' }));
    }
    refresh();
    return {};
}

/** También cancela una solicitud */
export async function unfollowUser(userId: string): Promise<ActionResult> {
    const me = await requireUser('/feed');
    if (typeof userId !== 'string') return { error: ACTION_FAILED };
    await db.delete(follow).where(followOf(me.id, userId));
    after(async () => {
        await forgetNotification({ userId, actorId: me.id, type: 'solicitud' });
        await forgetNotification({ userId, actorId: me.id, type: 'nuevo_seguidor' });
    });
    refresh();
    return {};
}

export async function removeFollower(userId: string): Promise<ActionResult> {
    const me = await requireUser('/profile/followers');
    if (typeof userId !== 'string') return { error: ACTION_FAILED };
    await db.delete(follow).where(followOf(userId, me.id));
    refresh();
    return {};
}

/** Rechazarla la borra: esa persona no recibe ningún aviso y puede volver a pedirlo */
export async function answerFollowRequest(userId: string, accept: boolean): Promise<ActionResult> {
    const me = await requireUser('/notifications');
    if (typeof userId !== 'string') return { error: ACTION_FAILED };
    const request = and(followOf(userId, me.id), eq(follow.status, 'pendiente'));
    if (accept === true) await db.update(follow).set({ status: 'aceptada' }).where(request);
    else await db.delete(follow).where(request);
    after(() => forgetNotification({ userId: me.id, actorId: userId, type: 'solicitud' }));
    refresh();
    return {};
}

export async function setArtistFollow(artistId: string, following: boolean): Promise<ActionResult> {
    const me = await requireUser('/feed');
    if (typeof artistId !== 'string') return { error: ACTION_FAILED };
    // Al dejar de seguirle se van también los avisos
    if (following === true) await db.insert(artistFollow).values({ userId: me.id, artistId }).onConflictDoNothing();
    else await db.delete(artistFollow).where(and(eq(artistFollow.userId, me.id), eq(artistFollow.artistId, artistId)));
    refresh();
    return {};
}

/** La campana: solo si ya le sigue */
export async function setArtistNotify(artistId: string, notify: boolean): Promise<ActionResult> {
    const me = await requireUser('/feed');
    if (typeof artistId !== 'string' || typeof notify !== 'boolean') return { error: ACTION_FAILED };
    await db.update(artistFollow).set({ notify }).where(and(eq(artistFollow.userId, me.id), eq(artistFollow.artistId, artistId)));
    refresh();
    return {};
}
