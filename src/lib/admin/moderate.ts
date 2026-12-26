// Piezas de las acciones de moderación: cada una va al historial y, si toca, avisa en la campana. Solo para el servidor.
import 'server-only';
import { randomUUID } from 'node:crypto';
import { after } from 'next/server';
import { and, eq, sql, type SQL } from 'drizzle-orm';
import type { BatchItem } from 'drizzle-orm/batch';
import { db } from '@/db';
import { moderationLog, notification, report, session, user } from '@/db/schema';
import type { ContentType } from '@/app/lib/adminModeration';
import { sendEmail } from '../email';

export type Statement = BatchItem<'pg'>;

/** Todo o nada */
export const runAll = (statements: Statement[]) => db.batch(statements as [Statement, ...Statement[]]);

type LogEntry = Omit<typeof moderationLog.$inferInsert, 'id' | 'createdAt'>;

/** Una línea del historial. Su id hace falta para los avisos, que van después */
export function logAction(entry: LogEntry): { logId: string; statement: Statement } {
    const logId = randomUUID();
    return { logId, statement: db.insert(moderationLog).values({ ...entry, id: logId }) };
}

/** Un aviso en la campana. Sin las casillas de Ajustes: los de moderación llegan siempre */
export const notice = (userId: string | null | undefined, logId: string, message: string): Statement[] =>
    userId ? [db.insert(notification).values({ userId, type: 'moderacion', logId, message }).onConflictDoNothing()] : [];

/** Lo mismo por correo, para las sanciones. Ya con la respuesta enviada: si falla, lo demás ya está hecho */
export function emailAccountNotice(userId: string | null | undefined, message: string): void {
    if (!userId) return;
    after(async () => {
        try {
            const [owner] = await db.select({ email: user.email }).from(user).where(and(eq(user.id, userId), eq(user.emailVerified, true)));
            if (!owner) return;
            await sendEmail({
                to: owner.email,
                subject: 'Aviso sobre tu cuenta de RVWD',
                title: 'Aviso sobre tu cuenta',
                text: message,
                reason: 'Te escribimos porque tienes una cuenta en RVWD.',
                action: { label: 'Ir a Contacto', url: `${process.env.BETTER_AUTH_URL}/contact` },
            });
        } catch (error) {
            console.error('No se ha podido mandar por correo un aviso de moderación', error);
        }
    });
}

export const REPORT_APPLIED = 'Hemos revisado tu denuncia y hemos tomado medidas. Gracias por avisarnos.';
export const REPORT_DISMISSED = 'Hemos revisado tu denuncia y lo que nos contaste no incumple las normas. Gracias por avisarnos.';

export const reportsOf = (type: ContentType, id: string): SQL => eq(type === 'rvw' ? report.reviewId : report.commentId, id);

export const countPending = (type: ContentType, id: string) =>
    db.$count(report, and(reportsOf(type, id), eq(report.status, 'en_revision')));

/** Da por válidas las denuncias pendientes de un contenido y se lo dice a quien las hizo */
export function applyPendingReports(type: ContentType, id: string, adminId: string, count: number): Statement[] {
    if (count === 0) return [];
    const log = logAction({
        adminId,
        action: count === 1 ? '1 denuncia marcada como aplicada' : `${count} denuncias marcadas como aplicadas`,
        ...(type === 'rvw' ? { reviewId: id } : { commentId: id }),
    });
    const column = type === 'rvw' ? sql`review_id` : sql`comment_id`;
    return [
        log.statement,
        db.execute(sql`
            insert into notification (id, user_id, type, log_id, message)
            select gen_random_uuid()::text, reporter_id, 'moderacion', ${log.logId}, ${REPORT_APPLIED}
            from report where ${column} = ${id} and status = 'en_revision' and reporter_id is not null
            on conflict do nothing`),
        db.update(report)
            .set({ status: 'aplicada', resolvedBy: adminId, resolvedAt: new Date(), seenAt: sql`coalesce(${report.seenAt}, now())` })
            .where(and(reportsOf(type, id), eq(report.status, 'en_revision'))),
    ];
}

/** Deja de poder entrar y se cierran sus sesiones. El motivo se le enseña al intentar entrar (src/lib/auth.ts) */
export const banStatements = (userId: string, banReason: string): Statement[] => [
    db.update(user).set({ banned: true, banReason, banExpires: null, suspendedUntil: null }).where(eq(user.id, userId)),
    db.delete(session).where(eq(session.userId, userId)),
];

/** Postgres: ya hay otra fila igual */
export function isDuplicate(error: unknown): boolean {
    const codeOf = (value: unknown) => (typeof value === 'object' && value !== null && 'code' in value ? value.code : undefined);
    return codeOf(error) === '23505' || (error instanceof Error && codeOf(error.cause) === '23505');
}
