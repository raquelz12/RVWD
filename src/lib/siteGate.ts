// El modo mantenimiento, para src/proxy.ts: si está activado y si quien entra es admin.
import { and, eq, gt } from 'drizzle-orm';
import { db } from '@/db';
import { session, siteSetting, user } from '@/db/schema';

/** Cada copia del servidor lo vuelve a mirar pasado este tiempo: es lo que puede tardar en notarse un cambio */
const RECHECK_MS = 10_000;
let last = { active: false, at: 0 };

export async function isUnderMaintenance(): Promise<boolean> {
    if (Date.now() - last.at < RECHECK_MS) return last.active;
    try {
        const [row] = await db.select({ value: siteSetting.value }).from(siteSetting).where(eq(siteSetting.key, 'maintenance'));
        last = { active: (row?.value as { active?: boolean } | undefined)?.active === true, at: Date.now() };
    } catch (error) {
        // Sin respuesta se sigue como estaba, y se vuelve a preguntar en un rato
        console.error('No se ha podido mirar el modo mantenimiento', error);
        last = { ...last, at: Date.now() };
    }
    return last.active;
}

/** `cookie`: la de sesión, que es el token y su firma separados por un punto. El token basta: solo lo tiene su dueño */
export async function isAdminCookie(cookie: string | null): Promise<boolean> {
    const token = cookie?.split('.')[0];
    if (!token) return false;
    try {
        const [row] = await db.select({ role: user.role }).from(session).innerJoin(user, eq(user.id, session.userId))
            .where(and(eq(session.token, decodeURIComponent(token)), gt(session.expiresAt, new Date())));
        return row?.role === 'admin';
    } catch {
        return false;
    }
}
