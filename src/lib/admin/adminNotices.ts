// Los avisos a los admin, por la campana y por correo, según lo que haya elegido cada uno en sus ajustes. Solo para el servidor.
import 'server-only';
import { and, eq, gt, sql, type SQL } from 'drizzle-orm';
import { db } from '@/db';
import { inboxMessage, report, user } from '@/db/schema';
import { DEFAULT_ADMIN_PREFS, type AdminNoticeKind, type AdminPrefs } from '@/app/lib/adminPrefs';
import { sendEmail } from '../email';
import { hello } from '../emailTemplate';

/** Con más avisos que estos en una hora solo suena la campana: una ola de spam agotaría los correos del día */
const MAX_EMAILS_PER_HOUR = 20;
const HOUR_MS = 60 * 60 * 1000;

interface Admin {
    id: string;
    name: string;
    email: string;
    prefs: AdminPrefs;
}

interface Notice {
    message: string;
    /** Ruta del panel */
    link: string;
    /** El mismo no se repite */
    eventKey: string;
    /** Quien lo ha provocado: si es admin, a él no se le avisa */
    actorId?: string;
}

async function getAdmins(): Promise<Admin[]> {
    const rows = await db.select({ id: user.id, name: user.name, email: user.email, prefs: user.adminPrefs }).from(user)
        .where(and(eq(user.role, 'admin'), eq(user.banned, false), sql`${user.deactivatedAt} is null`));
    return rows.map((row) => ({ ...row, prefs: { ...DEFAULT_ADMIN_PREFS, ...row.prefs } }));
}

/** Los pone en la campana. Devuelve a quién no se le había avisado ya */
async function ring(admins: Admin[], { message, link, eventKey }: Notice): Promise<string[]> {
    if (admins.length === 0) return [];
    const { rows } = await db.execute<{ user_id: string }>(sql`
        insert into notification (id, user_id, type, message, link, event_key)
        select gen_random_uuid()::text, id, 'admin', ${message}, ${link}, ${eventKey}
        from "user" where id in (${sql.join(admins.map(({ id }) => sql`${id}`), sql`, `)})
        on conflict do nothing returning user_id`);
    return rows.map((row) => row.user_id);
}

const panelUrl = (path: string) => `${process.env.BETTER_AUTH_URL}${path}`;

async function mail(admins: Admin[], subject: string, { message, link }: Pick<Notice, 'message' | 'link'>): Promise<void> {
    const results = await Promise.allSettled(admins.map((admin) => sendEmail({
        to: admin.email,
        subject,
        title: subject,
        text: `${hello(admin.name)} ${message}`,
        reason: 'Te escribimos porque eres admin de RVWD. Puedes cambiar estos avisos en los ajustes del panel.',
        action: { label: 'Abrir el panel', url: panelUrl(link) },
    })));
    for (const result of results) if (result.status === 'rejected') console.error('No se ha podido mandar un aviso a un admin', result.reason);
}

async function countLastHour(kind: AdminNoticeKind): Promise<number> {
    const since = new Date(Date.now() - HOUR_MS);
    return kind === 'reports' ? db.$count(report, gt(report.createdAt, since)) : db.$count(inboxMessage, gt(inboxMessage.createdAt, since));
}

const SUBJECT: Record<AdminNoticeKind, string> = { reports: 'Nueva denuncia', contact: 'Nuevo mensaje de contacto', suggestions: 'Nueva sugerencia' };

/** Se llama dentro de after(): si falla, lo demás ya está guardado */
export async function notifyAdmins(kind: AdminNoticeKind, notice: Notice): Promise<void> {
    try {
        const admins = (await getAdmins()).filter((admin) => admin.id !== notice.actorId);
        await ring(admins.filter((admin) => admin.prefs[kind].bell), notice);
        const byEmail = admins.filter((admin) => admin.prefs[kind].email);
        if (byEmail.length > 0 && (await countLastHour(kind)) <= MAX_EMAILS_PER_HOUR) await mail(byEmail, SUBJECT[kind], notice);
    } catch (error) {
        console.error('No se ha podido avisar a los admin', error);
    }
}

/** Lo mismo se ha denunciado muchas veces: por los dos sitios, aunque tengan apagado lo demás */
export async function notifyUrgent(count: number, notice: Notice): Promise<void> {
    try {
        const admins = (await getAdmins()).filter(({ id, prefs }) => id !== notice.actorId && prefs.urgentAt !== null && count >= prefs.urgentAt);
        const fresh = await ring(admins, notice);
        await mail(admins.filter((admin) => fresh.includes(admin.id)), 'Aviso urgente: varias denuncias', notice);
    } catch (error) {
        console.error('No se ha podido mandar un aviso urgente a los admin', error);
    }
}

const countOf = async (query: SQL) => (await db.execute<{ n: number }>(query)).rows[0].n;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Tarea diaria: lo que queda por atender. Sin nada pendiente no se manda */
export async function sendDailyDigest(): Promise<{ sent: number }> {
    const admins = (await getAdmins()).filter((admin) => admin.prefs.digest);
    if (admins.length === 0) return { sent: 0 };
    const [reports, contact, suggestions] = await Promise.all([
        countOf(sql`select count(*)::int as n from report where status = 'en_revision'`),
        countOf(sql`select count(*)::int as n from inbox_message where type = 'contacto' and status in ('recibido', 'en_curso')`),
        countOf(sql`select count(*)::int as n from inbox_message where type = 'sugerencia' and status = 'recibido'`),
    ]);
    const lines = [
        reports > 0 && `· ${plural(reports, 'denuncia por revisar', 'denuncias por revisar')}`,
        contact > 0 && `· ${plural(contact, 'mensaje de contacto abierto', 'mensajes de contacto abiertos')}`,
        suggestions > 0 && `· ${plural(suggestions, 'sugerencia nueva', 'sugerencias nuevas')}`,
    ].filter(Boolean);
    if (lines.length === 0) return { sent: 0 };
    await mail(admins, 'Lo que hay pendiente en RVWD', { message: `Esto es lo que queda por atender:\n\n${lines.join('\n')}`, link: '/admin/dashboard' });
    return { sent: admins.length };
}
