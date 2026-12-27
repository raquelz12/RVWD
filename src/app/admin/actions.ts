'use server';

// Lo que hacen los admins desde el panel. Cada acción comprueba que quien la pide lo es y queda en el historial
import { and, eq, gt, inArray, isNull, ne, sql } from 'drizzle-orm';
import { refresh } from 'next/cache';
import { db } from '@/db';
import { comment, report, review, sanction, user } from '@/db/schema';
import {
    AUTO_SUSPEND_DAYS, BAN_REASONS, MAX_SANCTIONS, NOTE_MAX, SANCTION_EXPIRY_DAYS, SANCTION_REASONS, SANCTION_TYPE_LABEL,
    TARGET_LABEL, nextSanction, sanctionReasonLabel, type ContentType, type UserRole,
} from '@/app/lib/adminModeration';
import { daysLabel } from '@/app/lib/moderationRules';
import { deleteAccountNow } from '@/lib/accountDeletion';
import {
    REPORT_APPLIED, REPORT_DISMISSED, applyPendingReports, banStatements, countPending, emailAccountNotice, isDuplicate, logAction, notice, runAll,
    type Statement,
} from '@/lib/admin/moderate';
import { getModerationRules } from '@/lib/admin/teamSettings';
import { formatDay } from '@/lib/dates';
import { requireAdmin } from '@/lib/session';
import { ACTION_FAILED, type ActionResult } from '@/lib/tryAction';

const GONE = 'Ha cambiado mientras tanto. Vuelve a cargar la página.';
const RULES = 'Puedes leer las normas y reclamar desde Contacto.';
const bannedText = (reason: string) => `Hemos baneado tu cuenta y ya no puedes entrar. Motivo: ${reason}. Si crees que es un error, escríbenos desde Contacto.`;
const DAY_MS = 24 * 60 * 60 * 1000;

const inDays = (days: number) => new Date(Date.now() + days * DAY_MS);

/** Una nota lista para guardar; null si está vacía o no vale */
function parseNote(value: unknown): string | null {
    const note = typeof value === 'string' ? value.trim() : '';
    return note && note.length <= NOTE_MAX ? note : null;
}

const isContentType = (value: unknown): value is ContentType => value === 'rvw' || value === 'comentario';

/** La cuenta sobre la que se actúa. Ni la propia ni la de otro admin: antes hay que quitarle el rol */
async function findTarget(userId: unknown, adminId: string) {
    if (typeof userId !== 'string') return { error: ACTION_FAILED };
    const [target] = await db
        .select({ id: user.id, role: user.role, banned: user.banned, suspendedUntil: user.suspendedUntil })
        .from(user)
        .where(eq(user.id, userId));
    if (!target) return { error: GONE };
    if (target.id === adminId) return { error: 'No puedes hacerlo con tu propia cuenta.' };
    if (target.role === 'admin') return { error: 'Es admin: quítale antes el rol.' };
    return { target };
}

async function findContent(type: ContentType, id: string) {
    const table = type === 'rvw' ? review : comment;
    const [row] = await db
        .select({ authorId: table.authorId, status: table.status, deletedByAuthor: table.deletedByAuthor })
        .from(table)
        .where(eq(table.id, id));
    if (!row) return null;
    if (type === 'comentario') return { ...row, name: 'un comentario tuyo' };
    const [{ title }] = await db.select({ title: review.title }).from(review).where(eq(review.id, id));
    return { ...row, name: `tu RVW «${title}»` };
}

const contentColumn = (type: ContentType, id: string) => (type === 'rvw' ? { reviewId: id } : { commentId: id });

// ---------- Sanciones, suspensiones y baneos ----------

interface SanctionInput {
    userId: string;
    reason: string;
    note: string;
    notify: boolean;
    /** Desde una denuncia: se da por válida */
    reportId?: string;
    /** Desde un contenido */
    content?: { type: ContentType; id: string; applyReports: boolean };
}

/** La penúltima sanción activa suspende la cuenta unos días y la última la banea */
export async function addSanction(input: SanctionInput): Promise<ActionResult> {
    const admin = await requireAdmin();
    const { target, error } = await findTarget(input?.userId, admin.id);
    if (!target) return { error };
    const note = parseNote(input.note);
    if (!note || !SANCTION_REASONS.some((option) => option.value === input.reason)) return { error: ACTION_FAILED };
    if (target.banned) return { error: 'Esta cuenta ya está baneada.' };

    // Lo que la provoca tiene que ser de esa persona
    let content: { type: ContentType; id: string; name: string } | null = null;
    let fromReport: { id: string; reporterId: string | null; isPending: boolean } | null = null;
    if (typeof input.reportId === 'string') {
        const [row] = await db.select().from(report).where(and(eq(report.id, input.reportId), eq(report.reportedUserId, target.id)));
        if (!row) return { error: GONE };
        fromReport = { id: row.id, reporterId: row.reporterId, isPending: row.status === 'en_revision' };
        const contentId = row.reviewId ?? row.commentId;
        const found = contentId && row.targetType !== 'perfil' ? await findContent(row.targetType, contentId) : null;
        if (found && contentId) content = { type: row.targetType as ContentType, id: contentId, name: found.name };
    } else if (input.content) {
        const { type, id } = input.content;
        if (!isContentType(type) || typeof id !== 'string') return { error: ACTION_FAILED };
        const found = await findContent(type, id);
        if (found?.authorId !== target.id) return { error: GONE };
        content = { type, id, name: found.name };
    }

    const count = await db.$count(sanction, and(eq(sanction.userId, target.id), gt(sanction.expiresAt, new Date())));
    const type = nextSanction(count);
    const reasonLabel = sanctionReasonLabel(input.reason);
    const cause = content ? contentColumn(content.type, content.id) : {};
    const log = logAction({
        adminId: admin.id, userId: target.id, reportId: fromReport?.id, ...cause,
        action: `Sanción por ${reasonLabel.toLowerCase()}: ${SANCTION_TYPE_LABEL[type].toLowerCase()}`, note,
    });
    const statements: Statement[] = [
        log.statement,
        db.insert(sanction).values({
            userId: target.id, adminId: admin.id, type, reason: input.reason, internalNote: note, reportId: fromReport?.id, ...cause,
            expiresAt: inDays(SANCTION_EXPIRY_DAYS),
        }),
    ];

    const about = `por ${reasonLabel.toLowerCase()}${content ? ` en ${content.name}` : ''}`;
    let message = `Has recibido un aviso ${about}. Con ${MAX_SANCTIONS} sanciones se cierra la cuenta. ${RULES}`;
    if (type === 'baneo') {
        const banReason = `${MAX_SANCTIONS} sanciones, la última por ${reasonLabel.toLowerCase()}`;
        statements.push(...banStatements(target.id, banReason));
        message = bannedText(banReason);
    } else if (type === 'suspension') {
        // Si ya estaba suspendida más días, se quedan
        const until = new Date(Math.max(inDays(AUTO_SUSPEND_DAYS).getTime(), target.suspendedUntil?.getTime() ?? 0));
        statements.push(db.update(user).set({ suspendedUntil: until }).where(eq(user.id, target.id)));
        message = `Has recibido una sanción ${about}. No puedes publicar ni comentar hasta el ${formatDay(until)}. ${RULES}`;
    }
    // Una cuenta baneada no puede ver la campana: se le dice por correo y al intentar entrar
    if (input.notify === true && type !== 'baneo') statements.push(...notice(target.id, log.logId, message));

    if (fromReport?.isPending) {
        statements.push(
            db.update(report).set({ status: 'aplicada', resolvedBy: admin.id, resolvedAt: new Date() }).where(eq(report.id, fromReport.id)),
            ...notice(fromReport.reporterId, log.logId, REPORT_APPLIED),
        );
    }
    if (content && input.content?.applyReports === true) {
        statements.push(...applyPendingReports(content.type, content.id, admin.id, await countPending(content.type, content.id)));
    }
    await runAll(statements);
    if (input.notify === true) emailAccountNotice(target.id, message);
    refresh();
    return {};
}

/** Deja de contar, pero se queda guardada. No quita la suspensión ni el baneo que trajera */
export async function removeSanction(sanctionId: string, notify: boolean): Promise<ActionResult> {
    const admin = await requireAdmin();
    if (typeof sanctionId !== 'string') return { error: ACTION_FAILED };
    const [found] = await db.select().from(sanction).where(and(eq(sanction.id, sanctionId), gt(sanction.expiresAt, new Date())));
    if (!found) return { error: GONE };
    const reason = sanctionReasonLabel(found.reason).toLowerCase();
    const message = `Hemos quitado tu sanción por ${reason}.`;
    const log = logAction({ adminId: admin.id, userId: found.userId, action: `Sanción por ${reason} quitada` });
    await runAll([
        log.statement,
        db.update(sanction).set({ expiresAt: new Date() }).where(eq(sanction.id, sanctionId)),
        ...(notify === true ? notice(found.userId, log.logId, message) : []),
    ]);
    if (notify === true) emailAccountNotice(found.userId, message);
    refresh();
    return {};
}

export async function suspendUser(userId: string, days: number, notify: boolean): Promise<ActionResult> {
    const admin = await requireAdmin();
    const { target, error } = await findTarget(userId, admin.id);
    if (!target) return { error };
    if (!(await getModerationRules()).suspendDays.includes(days)) return { error: 'Esa duración ya no está en los ajustes. Vuelve a cargar la página.' };
    if (target.banned) return { error: GONE };
    const until = inDays(days);
    const message = `Hemos suspendido tu cuenta: no puedes publicar ni comentar hasta el ${formatDay(until)}. ${RULES}`;
    const log = logAction({ adminId: admin.id, userId, action: `Cuenta suspendida ${daysLabel(days)}` });
    await runAll([
        log.statement,
        db.update(user).set({ suspendedUntil: until }).where(eq(user.id, userId)),
        ...(notify === true ? notice(userId, log.logId, message) : []),
    ]);
    if (notify === true) emailAccountNotice(userId, message);
    refresh();
    return {};
}

export async function banUser(userId: string, reason: string): Promise<ActionResult> {
    const admin = await requireAdmin();
    const { target, error } = await findTarget(userId, admin.id);
    if (!target) return { error };
    const label = BAN_REASONS.find((option) => option.value === reason)?.label;
    if (!label) return { error: ACTION_FAILED };
    await runAll([
        logAction({ adminId: admin.id, userId, action: 'Cuenta baneada', note: label }).statement,
        ...banStatements(userId, label),
    ]);
    emailAccountNotice(userId, bannedText(label));
    refresh();
    return {};
}

/** Quita la suspensión o el baneo */
export async function reactivateUser(userId: string, notify: boolean): Promise<ActionResult> {
    const admin = await requireAdmin();
    const { target, error } = await findTarget(userId, admin.id);
    if (!target) return { error };
    const message = 'Tu cuenta vuelve a estar activa: ya puedes publicar y comentar.';
    const log = logAction({ adminId: admin.id, userId, action: target.banned ? 'Baneo quitado' : 'Suspensión levantada' });
    await runAll([
        log.statement,
        db.update(user).set({ banned: false, banReason: null, banExpires: null, suspendedUntil: null }).where(eq(user.id, userId)),
        ...(notify === true ? notice(userId, log.logId, message) : []),
    ]);
    if (notify === true) emailAccountNotice(userId, message);
    refresh();
    return {};
}

export async function setUserRole(userId: string, role: UserRole): Promise<ActionResult> {
    const admin = await requireAdmin();
    if (typeof userId !== 'string' || (role !== 'usuario' && role !== 'admin')) return { error: ACTION_FAILED };
    if (userId === admin.id) return { error: 'No puedes cambiar tu propio rol.' };
    const [target] = await db.select({ role: user.role, banned: user.banned }).from(user).where(eq(user.id, userId));
    if (!target) return { error: GONE };
    if (target.banned && role === 'admin') return { error: 'Está baneado: quítale antes el baneo.' };
    if (target.role !== role) {
        await runAll([
            logAction({ adminId: admin.id, userId, action: role === 'admin' ? 'Ahora es admin' : 'Deja de ser admin' }).statement,
            db.update(user).set({ role }).where(eq(user.id, userId)),
        ]);
    }
    refresh();
    return {};
}

/** Sin los 30 días para recuperarla. Sin refresh: quien llama vuelve al listado */
export async function deleteUserAccount(userId: string): Promise<ActionResult> {
    const admin = await requireAdmin();
    const { target, error } = await findTarget(userId, admin.id);
    if (!target) return { error };
    await deleteAccountNow(target.id);
    await runAll([logAction({ adminId: admin.id, action: 'Cuenta eliminada por un admin' }).statement]);
    return {};
}

// ---------- Denuncias ----------

/** Al abrirla deja de salir como nueva */
export async function markReportSeen(reportId: string): Promise<void> {
    await requireAdmin();
    if (typeof reportId !== 'string') return;
    const seen = await db
        .update(report)
        .set({ seenAt: new Date() })
        .where(and(eq(report.id, reportId), isNull(report.seenAt)))
        .returning({ id: report.id });
    if (seen.length > 0) refresh();
}

interface ResolveInput {
    resolution: 'aplicada' | 'descartada';
    /** Obligatoria para aplicarla */
    note: string;
    notifyReporter: boolean;
    notifyReported: boolean;
}

const REPORTED_NAME = { rvw: 'una RVW tuya', comentario: 'un comentario tuyo', perfil: 'tu perfil' } as const;

export async function resolveReport(reportId: string, input: ResolveInput): Promise<ActionResult> {
    const admin = await requireAdmin();
    const { resolution } = input ?? {};
    const note = parseNote(input?.note);
    if (typeof reportId !== 'string' || (resolution !== 'aplicada' && resolution !== 'descartada') || (resolution === 'aplicada' && !note)) {
        return { error: ACTION_FAILED };
    }
    const [found] = await db.select().from(report).where(and(eq(report.id, reportId), eq(report.status, 'en_revision')));
    if (!found) return { error: GONE };
    const applied = resolution === 'aplicada';
    const log = logAction({
        adminId: admin.id, userId: found.reportedUserId, reportId, reviewId: found.reviewId, commentId: found.commentId, note,
        action: `Denuncia de ${TARGET_LABEL[found.targetType]} ${resolution}`,
    });
    await runAll([
        log.statement,
        db.update(report)
            .set({ status: resolution, resolvedBy: admin.id, resolvedAt: new Date(), seenAt: found.seenAt ?? new Date() })
            .where(eq(report.id, reportId)),
        ...(input.notifyReporter === true ? notice(found.reporterId, log.logId, applied ? REPORT_APPLIED : REPORT_DISMISSED) : []),
        ...(input.notifyReported === true
            ? notice(
                found.reportedUserId, log.logId,
                `Hemos revisado una denuncia sobre ${REPORTED_NAME[found.targetType]} y ${applied ? `incumple las normas. ${RULES}` : 'no incumple las normas.'}`,
            )
            : []),
    ]);
    refresh();
    return {};
}

export async function reopenReport(reportId: string, rawNote: string, notifyReporter: boolean): Promise<ActionResult> {
    const admin = await requireAdmin();
    const note = parseNote(rawNote);
    if (typeof reportId !== 'string' || !note) return { error: ACTION_FAILED };
    const [found] = await db.select().from(report).where(and(eq(report.id, reportId), ne(report.status, 'en_revision')));
    if (!found) return { error: GONE };
    const log = logAction({
        adminId: admin.id, userId: found.reportedUserId, reportId, reviewId: found.reviewId, commentId: found.commentId, note, action: 'Denuncia reabierta',
    });
    try {
        await runAll([
            log.statement,
            db.update(report).set({ status: 'en_revision', resolvedBy: null, resolvedAt: null }).where(eq(report.id, reportId)),
            ...(notifyReporter === true ? notice(found.reporterId, log.logId, 'Vamos a revisar otra vez una denuncia que hiciste.') : []),
        ]);
    } catch (error) {
        if (isDuplicate(error)) return { error: 'Esa persona ha vuelto a denunciar lo mismo y está en revisión: resuelve esa.' };
        throw error;
    }
    refresh();
    return {};
}

// ---------- Contenido ----------

interface ModerateInput {
    note: string;
    notifyAuthor: boolean;
    applyReports: boolean;
}

const ACTION_TEXT = {
    oculta: { rvw: 'RVW ocultada', comentario: 'Comentario ocultado', notice: 'ocultado' },
    eliminada: { rvw: 'RVW eliminada', comentario: 'Comentario eliminado', notice: 'eliminado' },
} as const;

export async function moderateContent(type: ContentType, id: string, status: 'oculta' | 'eliminada', input: ModerateInput): Promise<ActionResult> {
    const admin = await requireAdmin();
    const note = parseNote(input?.note);
    if (!isContentType(type) || typeof id !== 'string' || (status !== 'oculta' && status !== 'eliminada') || !note) return { error: ACTION_FAILED };
    const found = await findContent(type, id);
    if (!found || found.status === 'eliminada' || found.status === status) return { error: GONE };

    const table = type === 'rvw' ? review : comment;
    const log = logAction({ adminId: admin.id, userId: found.authorId, ...contentColumn(type, id), action: ACTION_TEXT[status][type], note });
    await runAll([
        ...(input.applyReports === true ? applyPendingReports(type, id, admin.id, await countPending(type, id)) : []),
        log.statement,
        db.update(table)
            .set({ status, deletedAt: status === 'eliminada' ? new Date() : null })
            .where(and(eq(table.id, id), ne(table.status, 'eliminada'))),
        ...(input.notifyAuthor === true
            ? notice(found.authorId, log.logId, `Hemos ${ACTION_TEXT[status].notice} ${found.name} porque incumple las normas. ${RULES}`)
            : []),
    ]);
    refresh();
    return {};
}

/** Vuelve a publicar lo que un admin ocultó o eliminó. Lo que eliminó su autor, no */
export async function restoreContent(type: ContentType, id: string): Promise<ActionResult> {
    const admin = await requireAdmin();
    if (!isContentType(type) || typeof id !== 'string') return { error: ACTION_FAILED };
    const found = await findContent(type, id);
    if (!found || found.status === 'publicada' || found.deletedByAuthor) return { error: GONE };
    const table = type === 'rvw' ? review : comment;
    try {
        await runAll([
            logAction({
                adminId: admin.id, userId: found.authorId, ...contentColumn(type, id),
                action: type === 'rvw' ? 'RVW publicada de nuevo' : 'Comentario publicado de nuevo',
            }).statement,
            db.update(table)
                .set({ status: 'publicada', deletedAt: null })
                .where(and(eq(table.id, id), inArray(table.status, ['oculta', 'eliminada']), sql`not ${table.deletedByAuthor}`)),
        ]);
    } catch (error) {
        if (isDuplicate(error)) return { error: 'Su autor ya ha escrito otra RVW de lo mismo: solo puede haber una publicada.' };
        throw error;
    }
    refresh();
    return {};
}
