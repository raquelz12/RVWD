// Eliminar una cuenta en dos pasos: primero se cierra (30 días para recuperarla iniciando sesión) y después
// la tarea diaria (src/app/api/cron/delete-accounts) la borra del todo. Solo para el servidor.
import 'server-only';
import { and, eq, inArray, lte, ne, sql } from 'drizzle-orm';
import { db } from '@/db';
import { comment, review, session, user } from '@/db/schema';
import { ACCOUNT_RECOVERY_DAYS } from '@/app/lib/accountRules';
import { deleteAvatar } from './avatars';

const RECOVERY_MS = ACCOUNT_RECOVERY_DAYS * 24 * 60 * 60 * 1000;

/** El día en que se borra del todo una cuenta cerrada en esa fecha */
export const deletionDate = (deactivatedAt: Date) => new Date(deactivatedAt.getTime() + RECOVERY_MS);

/** La cierra y cierra también todas sus sesiones */
export async function closeAccount(userId: string, deleteContent: boolean): Promise<void> {
    await db.batch([
        db.update(user).set({ deactivatedAt: new Date(), deleteContent }).where(eq(user.id, userId)),
        db.delete(session).where(eq(session.userId, userId)),
    ]);
}

export async function reopenAccount(userId: string): Promise<void> {
    await db.update(user).set({ deactivatedAt: null, deleteContent: false }).where(eq(user.id, userId));
}

/** Borra del todo las cuentas a las que se les ha pasado el plazo. Si una falla, sigue con las demás */
export async function deleteExpiredAccounts(): Promise<{ deleted: number; failed: number }> {
    const limit = new Date(Date.now() - RECOVERY_MS);
    const expired = await db.select({ id: user.id }).from(user).where(and(lte(user.deactivatedAt, limit), ne(user.role, 'admin')));
    const result = { deleted: 0, failed: 0 };
    for (const { id } of expired) {
        try {
            if (await deleteForever(id, limit)) result.deleted += 1;
        } catch (error) {
            console.error('No se ha podido borrar una cuenta con el plazo cumplido', error);
            result.failed += 1;
        }
    }
    return result;
}

/** La que elimina un admin: al momento, con sus RVWs y comentarios */
export async function deleteAccountNow(userId: string): Promise<void> {
    const now = new Date();
    await db.batch([
        db.update(user).set({ deactivatedAt: now, deleteContent: true }).where(eq(user.id, userId)),
        db.delete(session).where(eq(session.userId, userId)),
    ]);
    if (!(await deleteForever(userId, now))) throw new Error('No se ha podido borrar la cuenta');
}

/** false si la han recuperado mientras tanto */
async function deleteForever(userId: string, limit: Date): Promise<boolean> {
    // Cada paso vuelve a mirar que siga cerrada, y el primero bloquea la fila: no se puede recuperar a mitad
    const isExpired = and(eq(user.id, userId), lte(user.deactivatedAt, limit));
    const contentOwner = () => db.select({ id: user.id }).from(user).where(and(isExpired, eq(user.deleteContent, true)));

    // Comentarios de los que cuelga alguna respuesta de otra persona (directa o más abajo)
    const withOthersReplies = sql`(
        with recursive kept as (
            select parent_id as id from comment
            where parent_id is not null and author_id is distinct from ${userId}
                and review_id in (select review_id from comment where author_id = ${userId})
            union
            select c.parent_id from comment c join kept on c.id = kept.id where c.parent_id is not null
        )
        select id from kept
    )`;

    // batch: o se hace todo o nada
    const [, , , , , deleted] = await db.batch([
        db.select({ id: user.id }).from(user).where(isExpired).for('update'),
        db.delete(review).where(inArray(review.authorId, contentOwner())),
        db.delete(comment).where(and(inArray(comment.authorId, contentOwner()), sql`${comment.id} not in ${withOthersReplies}`)),
        // Los que quedan se vacían ("Comentario eliminado") para no llevarse las respuestas de los demás
        db.update(comment).set({ text: '', status: 'eliminada', deletedAt: new Date(), deletedByAuthor: true }).where(inArray(comment.authorId, contentOwner())),
        // Las RVWs de una cuenta privada siguen sin verse cuando ya no se sepa de quién eran
        db.update(review).set({ authorWasPrivate: true }).where(inArray(
            review.authorId,
            db.select({ id: user.id }).from(user).where(and(isExpired, eq(user.privacy, 'privada'))),
        )),
        // Lo demás lo borra o lo deja sin autor la propia base de datos (onDelete en src/db/schema)
        db.delete(user).where(isExpired).returning({ image: user.image }),
    ]);
    if (deleted.length === 0) return false;
    await deleteAvatar(deleted[0].image);
    return true;
}
