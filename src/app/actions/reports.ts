'use server';

// Denunciar una RVW, un comentario o un perfil
import { and, eq, ne, sql } from 'drizzle-orm';
import { after } from 'next/server';
import { db } from '@/db';
import { comment, report, review, user } from '@/db/schema';
import { REPORT_DETAILS_MAX, REPORT_REASONS, type ReportReason, type ReportTargetType } from '@/app/lib/reports';
import { afterReport } from '@/lib/autoModeration';
import { findComment } from '@/lib/comments';
import { canUserDo, TOO_MANY } from '@/lib/rateLimit';
import { getReview } from '@/lib/reviews';
import { requireUser } from '@/lib/session';
import { ACTION_FAILED, type ActionResult } from '@/lib/tryAction';
import { isActive } from '@/lib/users';

const GONE = 'Esto ya no está disponible. Vuelve a cargar la página.';

type Reported = Pick<typeof report.$inferInsert, 'reviewId' | 'commentId' | 'reportedUserId' | 'snapshot'>;

/** Lo denunciado, con una copia de cómo está ahora. null si no existe, no puede verlo o es suyo */
async function findReported(type: ReportTargetType, id: string, userId: string): Promise<Reported | null> {
    if (type === 'rvw') {
        if (!(await getReview(id, userId))) return null;
        const [row] = await db
            .select({ authorId: review.authorId, title: review.title, text: review.text })
            .from(review)
            .where(eq(review.id, id));
        return row && row.authorId !== userId ? { reviewId: id, reportedUserId: row.authorId, snapshot: `${row.title}\n\n${row.text}` } : null;
    }
    if (type === 'comentario') {
        if (!(await findComment(id, userId))) return null;
        const [row] = await db.select({ authorId: comment.authorId, text: comment.text }).from(comment).where(eq(comment.id, id));
        return row && row.authorId !== userId ? { commentId: id, reportedUserId: row.authorId, snapshot: row.text } : null;
    }
    const [row] = await db
        // Igual que snapshotOf.perfil (src/lib/admin/reports.ts), para saber si ha cambiado
        .select({ snapshot: sql<string>`concat_ws(E'\n\n', concat_ws(' ', ${user.name}, ${user.lastName}), nullif(${user.bio}, ''))` })
        .from(user)
        .where(and(eq(user.id, id), ne(user.id, userId), isActive));
    return row ? { reportedUserId: id, snapshot: row.snapshot } : null;
}

export async function sendReport(type: ReportTargetType, id: string, reason: ReportReason, details: string): Promise<ActionResult> {
    const me = await requireUser('/feed');
    if (
        (type !== 'rvw' && type !== 'comentario' && type !== 'perfil') || typeof id !== 'string' || typeof details !== 'string'
        || details.length > REPORT_DETAILS_MAX || !REPORT_REASONS.some((option) => option.value === reason)
    ) return { error: ACTION_FAILED };
    if (!(await canUserDo('publish', me.id))) return { error: TOO_MANY };
    const reported = await findReported(type, id, me.id);
    if (!reported) return { error: GONE };
    const created = await db
        .insert(report)
        .values({ ...reported, reporterId: me.id, targetType: type, reason, details: details.trim() || null })
        // La misma, solo una vez mientras se revisa: lo asegura la base de datos
        .onConflictDoNothing()
        .returning({ id: report.id });
    if (created.length === 0) return { error: 'Ya lo has denunciado y lo estamos revisando.' };
    after(() => afterReport({ id: created[0].id, type, targetId: id, reporterId: me.id }));
    return {};
}
