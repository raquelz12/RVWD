'use server';

// Los formularios de /contact y /suggestions. Se puede escribir sin tener cuenta
import { and, eq, gt, or } from 'drizzle-orm';
import { after } from 'next/server';
import { db } from '@/db';
import { inboxMessage } from '@/db/schema';
import { CATEGORIES, INBOX_EMAIL_MAX, INBOX_MESSAGE_MAX, INBOX_NAME_MAX, categoryLabel, isInboxType, type InboxType } from '@/app/lib/inbox';
import { isValidEmail } from '@/app/lib/passwordReset';
import { notifyAdmins } from '@/lib/admin/adminNotices';
import { canConnectionDo } from '@/lib/rateLimit';
import { getSessionUser } from '@/lib/session';
import { ACTION_FAILED, type ActionResult } from '@/lib/tryAction';

const MAX_PER_HOUR = 3;
const HOUR_MS = 60 * 60 * 1000;

interface InboxInput {
    type: InboxType;
    /** Solo en contacto */
    name?: string;
    email: string;
    category: string;
    message: string;
    /** Un campo que las personas no ven: si viene relleno, es un robot */
    website: string;
}

const readText = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

export async function sendInboxMessage(input: InboxInput): Promise<ActionResult> {
    if (!isInboxType(input?.type)) return { error: ACTION_FAILED };
    const { type } = input;
    // Como si se hubiera enviado, para que no pruebe de otra forma
    if (readText(input.website)) return {};
    const name = readText(input.name);
    const email = readText(input.email).toLowerCase();
    const message = readText(input.message);
    if (!isValidEmail(email) || email.length > INBOX_EMAIL_MAX) return { error: 'Escribe un email válido.' };
    if (type === 'contacto' && (!name || name.length > INBOX_NAME_MAX)) return { error: `Escribe tu nombre (hasta ${INBOX_NAME_MAX} caracteres).` };
    if (!message || message.length > INBOX_MESSAGE_MAX) return { error: `Escribe el mensaje (hasta ${INBOX_MESSAGE_MAX} caracteres).` };
    if (!CATEGORIES[type].some((option) => option.value === input.category)) return { error: ACTION_FAILED };

    const me = await getSessionUser();
    const recent = await db.$count(inboxMessage, and(
        me ? or(eq(inboxMessage.userId, me.id), eq(inboxMessage.email, email)) : eq(inboxMessage.email, email),
        gt(inboxMessage.createdAt, new Date(Date.now() - HOUR_MS)),
    ));
    // También por conexión, para quien cambie de email en cada mensaje
    if (recent >= MAX_PER_HOUR || !(await canConnectionDo('inbox'))) {
        return { error: 'Ya nos has escrito varias veces en la última hora. Espera un poco antes de enviar otro mensaje.' };
    }
    const [created] = await db.insert(inboxMessage).values({
        type, email, message, category: input.category, userId: me?.id, name: type === 'contacto' ? name : null,
    }).returning({ id: inboxMessage.id });
    const category = categoryLabel(type, input.category);
    after(() => notifyAdmins(type === 'contacto' ? 'contact' : 'suggestions', {
        message: type === 'contacto' ? `Ha llegado un mensaje de contacto (${category}).` : `Ha llegado una sugerencia (${category}).`,
        link: `/admin/inbox/${created.id}`,
        eventKey: `mensaje ${created.id}`,
        actorId: me?.id,
    }));
    return {};
}
