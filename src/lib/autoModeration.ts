// Lo que la web modera sola, según las reglas de Admin > Ajustes: señalar palabras prohibidas y ocultar lo muy denunciado.
// Se llama dentro de after(): si falla, lo publicado o denunciado ya está guardado. Solo para el servidor.
import 'server-only';
import { and, eq, sql } from 'drizzle-orm';
import { db } from '@/db';
import { comment, report, review } from '@/db/schema';
import type { ContentType } from '@/app/lib/adminModeration';
import type { ReportTargetType } from '@/app/lib/reports';
import { toWords } from '@/utils/fold';
import { notifyAdmins, notifyUrgent } from './admin/adminNotices';
import { logAction, notice, runAll } from './admin/moderate';
import { getModerationRules } from './admin/teamSettings';

/** Palabras enteras, sin mirar mayúsculas, tildes ni signos: "ana" no salta con "mañana" */
export function findBannedWord(text: string, words: string[]): string | null {
    const inText = ` ${toWords(text).join(' ')} `;
    return words.find((word) => {
        const wanted = toWords(word).join(' ');
        return wanted !== '' && inText.includes(` ${wanted} `);
    }) ?? null;
}

/** Al publicar o editar: si lleva una palabra prohibida, se abre una denuncia automática */
export async function checkBannedWords(type: ContentType, id: string): Promise<void> {
    try {
        const { words } = await getModerationRules();
        if (words.length === 0) return;
        const [content] = type === 'rvw'
            ? await db.select({ authorId: review.authorId, text: sql<string>`${review.title} || E'\n\n' || ${review.text}` }).from(review).where(eq(review.id, id))
            : await db.select({ authorId: comment.authorId, text: comment.text }).from(comment).where(eq(comment.id, id));
        const word = content && findBannedWord(content.text, words);
        if (!word) return;
        const column = type === 'rvw' ? report.reviewId : report.commentId;
        // El mismo texto ya se revisó: no se vuelve a señalar
        if (await db.$count(report, and(eq(column, id), eq(report.automatic, true), eq(report.snapshot, content.text)))) return;
        const [created] = await db.insert(report).values({
            targetType: type,
            ...(type === 'rvw' ? { reviewId: id } : { commentId: id }),
            reportedUserId: content.authorId,
            reason: 'mal_uso',
            details: `Contiene «${word}», que está en la lista de palabras prohibidas.`,
            snapshot: content.text,
            automatic: true,
        }).onConflictDoNothing().returning({ id: report.id });
        if (!created) return;
        await notifyAdmins('reports', {
            message: `${type === 'rvw' ? 'Una RVW' : 'Un comentario'} contiene una palabra prohibida: «${word}».`,
            link: `/admin/reports/${created.id}`,
            eventKey: `denuncia ${created.id}`,
        });
    } catch (error) {
        console.error('No se han podido mirar las palabras prohibidas', error);
    }
}

const HIDDEN = { rvw: 'RVW ocultada', comentario: 'Comentario ocultado' } as const;

/** Lo oculta si sigue publicado, salvo que un admin ya lo revisara y lo volviera a publicar */
async function autoHide(type: ContentType, id: string, count: number): Promise<void> {
    const table = type === 'rvw' ? review : comment;
    const column = type === 'rvw' ? sql`review_id` : sql`comment_id`;
    const [hidden] = await db.update(table).set({ status: 'oculta' }).where(and(
        eq(table.id, id),
        eq(table.status, 'publicada'),
        sql`not exists (select 1 from moderation_log l where l.${column} = ${id} and l.action like '%de nuevo')`,
    )).returning({ authorId: table.authorId });
    if (!hidden) return;
    const log = logAction({
        userId: hidden.authorId,
        ...(type === 'rvw' ? { reviewId: id } : { commentId: id }),
        action: `Automático: ${HIDDEN[type]}`,
        note: `Ha llegado a ${count} denuncias pendientes.`,
    });
    await runAll([
        log.statement,
        ...notice(hidden.authorId, log.logId, `Hemos ocultado ${type === 'rvw' ? 'una RVW tuya' : 'un comentario tuyo'} mientras revisamos varias denuncias.`),
    ]);
}

interface NewReport {
    id: string;
    type: ReportTargetType;
    /** El de la RVW, el comentario o el perfil */
    targetId: string;
    reporterId: string;
}

const REPORTED = { rvw: 'una RVW', comentario: 'un comentario', perfil: 'un perfil' } as const;

/** Al recibir una denuncia: avisa a los admin y mira si ya son demasiadas */
export async function afterReport({ id, type, targetId, reporterId }: NewReport): Promise<void> {
    const link = `/admin/reports/${id}`;
    await notifyAdmins('reports', { message: `Han denunciado ${REPORTED[type]}.`, link, eventKey: `denuncia ${id}`, actorId: reporterId });
    try {
        const column = { rvw: report.reviewId, comentario: report.commentId, perfil: report.reportedUserId }[type];
        // Solo las de personas
        const count = await db.$count(report, and(
            eq(column, targetId), eq(report.targetType, type), eq(report.status, 'en_revision'), eq(report.automatic, false),
        ));
        await notifyUrgent(count, { message: `Varias personas han denunciado ${REPORTED[type]} (${count} denuncias por revisar).`, link, eventKey: `urgente ${type} ${targetId}` });
        const { autoHideAt } = await getModerationRules();
        if (type !== 'perfil' && autoHideAt !== null && count >= autoHideAt) await autoHide(type, targetId, count);
    } catch (error) {
        console.error('No se ha podido revisar cuántas denuncias tiene algo', error);
    }
}
