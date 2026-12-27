'use server';

// Lo que hacen los admins con los mensajes de la Bandeja. Los cambios quedan en su historial
import { and, eq, inArray, ne } from 'drizzle-orm';
import { refresh } from 'next/cache';
import { db } from '@/db';
import { inboxActivity, inboxMessage, notification } from '@/db/schema';
import { formatDate } from '@/app/lib/adminFilters';
import { INBOX_NOTE_MAX, INBOX_REPLY_MAX, STATUSES, statusLabel, type InboxStatus, type InboxType } from '@/app/lib/inbox';
import { runAll, type Statement } from '@/lib/admin/moderate';
import { getReplySettings } from '@/lib/admin/teamSettings';
import { toDay } from '@/lib/dates';
import { sendEmail } from '@/lib/email';
import { requireAdmin } from '@/lib/session';
import { ACTION_FAILED, type ActionResult } from '@/lib/tryAction';

const GONE = 'Este mensaje ya no existe. Vuelve a cargar la página.';
/** Una página del listado y de sobra */
const MAX_IDS = 100;

type Message = typeof inboxMessage.$inferSelect;

const areIds = (ids: unknown): ids is string[] =>
    Array.isArray(ids) && ids.length > 0 && ids.length <= MAX_IDS && ids.every((id) => typeof id === 'string');
const isStatusOf = (type: InboxType, status: unknown): status is InboxStatus => STATUSES[type].some((option) => option.value === status);

const EXCERPT_LENGTH = 60;
const excerpt = (text: string) => {
    const line = text.replace(/\s+/g, ' ');
    return line.length > EXCERPT_LENGTH ? `${line.slice(0, EXCERPT_LENGTH).trimEnd()}…` : line;
};

/** Lo que dice la campana a quien hizo la sugerencia. De vuelta a "Recibida" no se avisa */
const SUGGESTION_NOTICE: Partial<Record<InboxStatus, (title: string) => string>> = {
    en_estudio: (title) => `Estamos estudiando tu sugerencia «${title}».`,
    en_desarrollo: (title) => `Tu sugerencia «${title}» ya está en desarrollo.`,
    implementado: (title) => `Tu sugerencia «${title}» ya está disponible. ¡Gracias por la idea!`,
    descartado: (title) => `Por ahora no vamos a hacer tu sugerencia «${title}», pero gracias por la idea.`,
};

/** El cambio de estado y su aviso. Sin la línea del historial, que depende de quién lo cambie */
function changeStatus(message: Message, status: InboxStatus): Statement[] {
    const statements: Statement[] = [db.update(inboxMessage).set({ status }).where(eq(inboxMessage.id, message.id))];
    if (message.type !== 'sugerencia' || !message.userId) return statements;
    // Solo el último: si cambia varias veces, los anteriores ya no valen
    statements.push(db.delete(notification).where(eq(notification.inboxId, message.id)));
    const text = SUGGESTION_NOTICE[status]?.(excerpt(message.message));
    if (text) statements.push(db.insert(notification).values({ userId: message.userId, type: 'sugerencia', inboxId: message.id, message: text }).onConflictDoNothing());
    return statements;
}

const changeText = (message: Message, status: InboxStatus) => `${statusLabel(message.type, message.status)} → ${statusLabel(message.type, status)}`;

export async function setInboxRead(ids: string[], read: boolean): Promise<ActionResult> {
    await requireAdmin();
    if (!areIds(ids) || typeof read !== 'boolean') return { error: ACTION_FAILED };
    const changed = await db
        .update(inboxMessage)
        .set({ read })
        .where(and(inArray(inboxMessage.id, ids), ne(inboxMessage.read, read)))
        .returning({ id: inboxMessage.id });
    if (changed.length > 0) refresh();
    return {};
}

export async function setInboxStatus(ids: string[], status: InboxStatus): Promise<ActionResult> {
    const admin = await requireAdmin();
    if (!areIds(ids)) return { error: ACTION_FAILED };
    const messages = await db.select().from(inboxMessage).where(inArray(inboxMessage.id, ids));
    if (messages.length === 0) return { error: GONE };
    if (!messages.every((message) => isStatusOf(message.type, status))) return { error: ACTION_FAILED };
    const statements = messages.filter((message) => message.status !== status).flatMap((message) => [
        ...changeStatus(message, status),
        db.insert(inboxActivity).values({ messageId: message.id, kind: 'evento', adminId: admin.id, text: `Estado: ${changeText(message, status)}` }),
    ]);
    if (statements.length > 0) await runAll(statements);
    refresh();
    return {};
}

export async function addInboxNote(id: string, rawText: string): Promise<ActionResult> {
    const admin = await requireAdmin();
    const text = typeof rawText === 'string' ? rawText.trim() : '';
    if (typeof id !== 'string' || !text || text.length > INBOX_NOTE_MAX) return { error: ACTION_FAILED };
    if ((await db.$count(inboxMessage, eq(inboxMessage.id, id))) === 0) return { error: GONE };
    await db.insert(inboxActivity).values({ messageId: id, kind: 'nota', adminId: admin.id, text });
    refresh();
    return {};
}

/** La manda por correo a quien escribió y la guarda en la conversación */
export async function replyToInbox(id: string, rawText: string, status: InboxStatus): Promise<ActionResult> {
    const admin = await requireAdmin();
    const body = typeof rawText === 'string' ? rawText.trim() : '';
    if (typeof id !== 'string' || !body || body.length > INBOX_REPLY_MAX) return { error: ACTION_FAILED };
    const [message] = await db.select().from(inboxMessage).where(eq(inboxMessage.id, id));
    if (!message) return { error: GONE };
    if (!isStatusOf(message.type, status)) return { error: ACTION_FAILED };
    const text = `${body}\n\n${(await getReplySettings()).signature}`;
    // Primero el correo: si no sale, no se guarda como enviada
    try {
        await sendEmail({
            to: message.email,
            subject: message.type === 'contacto' ? 'Respuesta a tu mensaje a RVWD' : 'Respuesta a tu sugerencia para RVWD',
            title: message.type === 'contacto' ? 'Hemos respondido a tu mensaje' : 'Hemos respondido a tu sugerencia',
            text,
            quote: { label: `Lo que nos escribiste el ${formatDate(toDay(message.createdAt))}`, text: message.message },
            reason: 'Te escribimos porque nos mandaste un mensaje desde RVWD.',
        });
    } catch (error) {
        console.error('No se ha podido mandar una respuesta de la Bandeja', error);
        return { error: 'No se ha podido enviar el correo, así que la respuesta no se ha guardado. Vuelve a intentarlo en un momento.' };
    }
    const changes = message.status !== status;
    await runAll([
        db.insert(inboxActivity).values({ messageId: id, kind: 'respuesta', adminId: admin.id, text }),
        db.insert(inboxActivity).values({
            messageId: id, kind: 'evento', adminId: admin.id, text: changes ? `Respuesta enviada · ${changeText(message, status)}` : 'Respuesta enviada',
        }),
        ...(changes ? changeStatus(message, status) : []),
    ]);
    refresh();
    return {};
}
