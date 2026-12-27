// Denuncias, sanciones, historial de moderación y buzón (contacto y sugerencias).
// Si se elimina una cuenta, sus denuncias y sanciones se quedan (sin el usuario) para moderación.
import { sql } from 'drizzle-orm';
import { boolean, check, index, pgEnum, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';
import { user } from './auth';
import { createdAt, id } from './common';
import { comment, review } from './social';

// ---------- Denuncias ----------

export const reportTarget = pgEnum('report_target', ['rvw', 'comentario', 'perfil']);
export const reportReason = pgEnum('report_reason', ['spam', 'lenguaje_inapropiado', 'acoso', 'mal_uso']);
export const reportStatus = pgEnum('report_status', ['en_revision', 'aplicada', 'descartada']);

export const report = pgTable('report', {
    id: id(),
    reporterId: text().references(() => user.id, { onDelete: 'set null' }),
    targetType: reportTarget().notNull(),
    // Lo denunciado: la RVW o el comentario (si es eso) y siempre su autor, para filtrar por usuario
    reviewId: text().references(() => review.id, { onDelete: 'set null' }),
    commentId: text().references(() => comment.id, { onDelete: 'set null' }),
    reportedUserId: text().references(() => user.id, { onDelete: 'set null' }),
    reason: reportReason().notNull(),
    details: text(),
    /** La pone la web al encontrar una palabra prohibida: no hay nadie detrás */
    automatic: boolean().notNull().default(false),
    /** Copia de lo denunciado al enviarla, por si luego se edita. Se vacía 90 días después de resolverla */
    snapshot: text(),
    status: reportStatus().notNull().default('en_revision'),
    resolvedBy: text().references(() => user.id, { onDelete: 'set null' }),
    resolvedAt: timestamp({ withTimezone: true }),
    /** Cuándo la vio un admin por primera vez (las no vistas salen marcadas) */
    seenAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
}, (t) => [
    check('report_details_length', sql`char_length(${t.details}) <= 500`),
    // Lo mismo no se denuncia dos veces mientras se revisa
    uniqueIndex('report_once_review').on(t.reporterId, t.reviewId).where(sql`${t.status} = 'en_revision' and ${t.targetType} = 'rvw'`),
    uniqueIndex('report_once_comment').on(t.reporterId, t.commentId).where(sql`${t.status} = 'en_revision' and ${t.targetType} = 'comentario'`),
    uniqueIndex('report_once_user').on(t.reporterId, t.reportedUserId).where(sql`${t.status} = 'en_revision' and ${t.targetType} = 'perfil'`),
    uniqueIndex('report_auto_review').on(t.reviewId).where(sql`${t.automatic} and ${t.status} = 'en_revision' and ${t.targetType} = 'rvw'`),
    uniqueIndex('report_auto_comment').on(t.commentId).where(sql`${t.automatic} and ${t.status} = 'en_revision' and ${t.targetType} = 'comentario'`),
    index().on(t.status, t.createdAt),
    index().on(t.reportedUserId),
    index().on(t.reporterId),
    index().on(t.reviewId),
    index().on(t.commentId),
]);

// ---------- Sanciones ----------

export const sanctionType = pgEnum('sanction_type', ['aviso', 'suspension', 'baneo']);

export const sanction = pgTable('sanction', {
    id: id(),
    userId: text().references(() => user.id, { onDelete: 'set null' }),
    adminId: text().references(() => user.id, { onDelete: 'set null' }),
    type: sanctionType().notNull(),
    /** Motivo (las listas de motivos se pueden cambiar, por eso es texto) */
    reason: text().notNull(),
    internalNote: text().notNull().default(''),
    // Lo que la provocó, si viene de un contenido o de una denuncia
    reviewId: text().references(() => review.id, { onDelete: 'set null' }),
    commentId: text().references(() => comment.id, { onDelete: 'set null' }),
    reportId: text().references(() => report.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    /** Cuándo deja de contar para el baneo automático */
    expiresAt: timestamp({ withTimezone: true }),
}, (t) => [index().on(t.userId, t.createdAt)]);

/** Lo que hacen los admins (ocultar, restaurar, sancionar...): el historial de las fichas de contenido y usuario */
export const moderationLog = pgTable('moderation_log', {
    id: id(),
    adminId: text().references(() => user.id, { onDelete: 'set null' }),
    action: text().notNull(),
    note: text(),
    // Sobre qué se hizo
    userId: text().references(() => user.id, { onDelete: 'set null' }),
    reviewId: text().references(() => review.id, { onDelete: 'set null' }),
    commentId: text().references(() => comment.id, { onDelete: 'set null' }),
    reportId: text().references(() => report.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
}, (t) => [
    index().on(t.userId),
    index().on(t.reviewId),
    index().on(t.commentId),
    index().on(t.reportId),
]);

// ---------- Buzón: contacto y sugerencias ----------

export const inboxType = pgEnum('inbox_type', ['contacto', 'sugerencia']);

// Los estados de los dos tipos van juntos; el check de abajo limita cuáles vale cada uno.
// En neutro: la pantalla pone "Recibido" o "Recibida", "Implementada"...
export const inboxStatus = pgEnum('inbox_status', [
    'recibido', 'en_curso', 'en_estudio', 'en_desarrollo', 'resuelto', 'implementado', 'descartado',
]);

export const inboxMessage = pgTable('inbox_message', {
    id: id(),
    type: inboxType().notNull(),
    /** Vacío si escribe alguien sin cuenta */
    userId: text().references(() => user.id, { onDelete: 'set null' }),
    name: text(),
    email: text().notNull(),
    /** Motivo de contacto o categoría de sugerencia (listas que pueden cambiar) */
    category: text().notNull(),
    message: text().notNull(),
    status: inboxStatus().notNull().default('recibido'),
    read: boolean().notNull().default(false),
    createdAt: createdAt(),
}, (t) => [
    check('inbox_status_by_type', sql`
        (${t.type} = 'contacto' and ${t.status} in ('recibido', 'en_curso', 'resuelto', 'descartado'))
        or (${t.type} = 'sugerencia' and ${t.status} in ('recibido', 'en_estudio', 'en_desarrollo', 'implementado', 'descartado'))
    `),
    check('inbox_message_length', sql`char_length(${t.message}) between 1 and 2000`),
    index().on(t.type, t.status, t.createdAt),
    index().on(t.email, t.createdAt),
    index().on(t.userId, t.createdAt),
]);

export const inboxActivityKind = pgEnum('inbox_activity_kind', ['respuesta', 'nota', 'evento']);

/** Respuestas al remitente, notas internas y cambios de estado de cada mensaje */
export const inboxActivity = pgTable('inbox_activity', {
    id: id(),
    messageId: text().notNull().references(() => inboxMessage.id, { onDelete: 'cascade' }),
    kind: inboxActivityKind().notNull(),
    adminId: text().references(() => user.id, { onDelete: 'set null' }),
    text: text().notNull(),
    createdAt: createdAt(),
}, (t) => [index().on(t.messageId, t.createdAt)]);
