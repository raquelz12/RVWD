// Leer comentarios. Quién puede verlos es quien puede ver su RVW: lo comprueba quien llama. Solo para el servidor.
import 'server-only';
import { and, asc, desc, eq, inArray, isNull, sql, type SQL } from 'drizzle-orm';
import { db } from '@/db';
import { comment, user } from '@/db/schema';
import type { ReviewComment } from '@/types/music';
import { visibleComment } from './commentVisibility';
import { getReview } from './reviews';

const PER_BATCH = 20;

const isVisible = sql<boolean>`${visibleComment('comment')}`;
/** Los del primer nivel que salen: los que se ven y los eliminados con alguna respuesta que se vea */
const isListed = sql`(${isVisible} or exists (select 1 from comment c where c.parent_id = comment.id and ${visibleComment('c')}))`;

async function findComments(viewerId: string | null, where: SQL | undefined, orderBy: SQL[], limit?: number) {
    const query = db
        .select({
            id: comment.id,
            parentId: comment.parentId,
            authorId: comment.authorId,
            username: user.username,
            image: user.image,
            deactivatedAt: user.deactivatedAt,
            isVisible,
            text: comment.text,
            createdAt: comment.createdAt,
            editedAt: comment.editedAt,
            favs: sql<number>`(select count(*)::int from fav_comment f where f.comment_id = comment.id)`,
            isFaved: sql<boolean>`exists (select 1 from fav_comment f where f.comment_id = comment.id and f.user_id = ${viewerId}::text)`,
        })
        .from(comment)
        .leftJoin(user, eq(user.id, comment.authorId))
        .where(where)
        .orderBy(...orderBy)
        .$dynamic();
    const rows = await (limit === undefined ? query : query.limit(limit));
    return rows.map((row): ReviewComment & { parentId: string | null } => ({
        id: row.id,
        parentId: row.parentId,
        author: row.isVisible && row.authorId !== null && row.deactivatedAt === null
            ? { id: row.authorId, username: row.username ?? '', pictureUrl: row.image ?? '/default-avatar.svg' }
            : null,
        isOwn: row.isVisible && viewerId !== null && row.authorId === viewerId,
        isFaved: row.isFaved,
        isDeleted: !row.isVisible,
        // El texto de uno eliminado no se manda al navegador
        text: row.isVisible ? row.text : '',
        createdAt: row.createdAt.toISOString(),
        edited: row.editedAt !== null,
        favs: row.favs,
        replies: [],
    }));
}

/** Cuántos hilos van delante del de ese comentario, contándolo. 0 si no está en esa RVW */
async function positionOf(reviewId: string, commentId: string): Promise<number> {
    const { rows } = await db.execute<{ position: number }>(sql`
        with target as (
            select root.created_at, root.id from comment
            inner join comment root on root.id = coalesce(comment.parent_id, comment.id)
            where comment.id = ${commentId} and comment.review_id = ${reviewId}
        )
        select count(*)::int as position from comment, target
        where comment.review_id = ${reviewId} and comment.parent_id is null and ${isListed}
            and (comment.created_at, comment.id) >= (target.created_at, target.id)
    `);
    return rows[0]?.position ?? 0;
}

/** Los más recientes primero, con sus respuestas por orden de llegada. focusId: se cargan los que hagan falta para que salga */
export async function getComments(reviewId: string, viewerId: string | null, batches: number, focusId?: string): Promise<{ comments: ReviewComment[]; nextBatch: number | null }> {
    const position = focusId ? await positionOf(reviewId, focusId) : 0;
    const shownBatches = Math.max(batches, Math.ceil(position / PER_BATCH));
    const shown = shownBatches * PER_BATCH;
    const found = await findComments(
        viewerId,
        and(eq(comment.reviewId, reviewId), isNull(comment.parentId), isListed),
        [desc(comment.createdAt), desc(comment.id)],
        // Uno más, para saber si quedan
        shown + 1,
    );
    const roots = found.slice(0, shown);
    const replies = roots.length > 0
        ? await findComments(viewerId, and(inArray(comment.parentId, roots.map((c) => c.id)), isVisible), [asc(comment.createdAt), asc(comment.id)])
        : [];
    const byParent = new Map<string, ReviewComment[]>();
    for (const { parentId, ...reply } of replies) byParent.set(parentId!, [...(byParent.get(parentId!) ?? []), reply]);
    return {
        comments: roots.map(({ parentId: _parentId, ...root }) => ({ ...root, replies: byParent.get(root.id) ?? [] })),
        nextBatch: found.length > shown ? shownBatches + 1 : null,
    };
}

/** Un comentario que esa persona puede ver, o null. rootId: el que abre su hilo; authorId es null si ha cerrado su cuenta */
export async function findComment(commentId: string, viewerId: string): Promise<{ reviewId: string; rootId: string; authorId: string | null } | null> {
    const [row] = await db
        .select({ reviewId: comment.reviewId, parentId: comment.parentId, authorId: comment.authorId, deactivatedAt: user.deactivatedAt })
        .from(comment)
        .leftJoin(user, eq(user.id, comment.authorId))
        .where(and(eq(comment.id, commentId), isVisible));
    if (!row || !(await getReview(row.reviewId, viewerId))) return null;
    return { reviewId: row.reviewId, rootId: row.parentId ?? commentId, authorId: row.deactivatedAt === null ? row.authorId : null };
}
