// Datos de la cuenta que solo ve su dueño (Ajustes). Solo para el servidor.
import 'server-only';
import { and, eq } from 'drizzle-orm';
import { db } from '@/db';
import { account, user } from '@/db/schema';
import { USERNAME_COOLDOWN_DAYS } from '@/app/lib/accountRules';
import { formatDay } from './dates';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Antes de esta fecha se tuvo que cambiar el usuario por última vez para poder cambiarlo ahora */
export const usernameCooldownLimit = () => new Date(Date.now() - USERNAME_COOLDOWN_DAYS * DAY_MS);

export async function getPreferences(userId: string) {
    const [row] = await db
        .select({
            privacy: user.privacy,
            showFullName: user.showFullName,
            notificationPrefs: user.notificationPrefs,
            usernameChangedAt: user.usernameChangedAt,
        })
        .from(user)
        .where(eq(user.id, userId));
    const { usernameChangedAt, ...preferences } = row;
    const waiting = usernameChangedAt && usernameChangedAt > usernameCooldownLimit();
    return {
        ...preferences,
        /** Desde qué día se puede volver a cambiar el usuario, o null si ya se puede */
        usernameLockedUntil: waiting ? formatDay(new Date(usernameChangedAt.getTime() + USERNAME_COOLDOWN_DAYS * DAY_MS)) : null,
    };
}

/** Día del último cambio de contraseña, o null si la cuenta no tiene (entra con Google) */
export async function getPasswordChangedOn(userId: string): Promise<string | null> {
    const [row] = await db
        .select({ updatedAt: account.updatedAt })
        .from(account)
        .where(and(eq(account.userId, userId), eq(account.providerId, 'credential')));
    return row ? formatDay(row.updatedAt) : null;
}

/** Los avisos del panel que ha elegido un admin; null si no los ha tocado */
export async function getAdminPrefs(userId: string) {
    const [row] = await db.select({ adminPrefs: user.adminPrefs }).from(user).where(eq(user.id, userId));
    return row?.adminPrefs ?? null;
}
