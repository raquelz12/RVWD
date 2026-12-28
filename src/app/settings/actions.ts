'use server';

// Guardar los cambios de la cuenta. Cualquiera puede llamar a estas acciones con cualquier dato:
// todas miran quién es con la sesión, validan lo que llega y solo tocan la fila de esa persona.
import { and, eq, isNull, lt, or, sql } from 'drizzle-orm';
import { APIError } from 'better-auth/api';
import { refresh } from 'next/cache';
import { headers } from 'next/headers';
import { after } from 'next/server';
import { db } from '@/db';
import { follow, notification, user } from '@/db/schema';
import { DEFAULT_NOTIFICATION_PREFS, type NotificationPrefs } from '@/db/schema/auth';
import { getPasswordChangedOn, usernameCooldownLimit } from '@/lib/account';
import { closeAccount } from '@/lib/accountDeletion';
import { auth } from '@/lib/auth';
import { canStoreAvatars, cleanAvatar, deleteAvatar, uploadAvatar } from '@/lib/avatars';
import { canStoreMoreAvatars, canUserDo } from '@/lib/rateLimit';
import { requireUser } from '@/lib/session';
import { copyTopCovers, parseTopSongs, replaceTopSongs } from '@/lib/topSongs';
import { ACTION_FAILED, type ActionResult } from '@/lib/tryAction';
import {
    BIO_MAX_LENGTH,
    NAME_MAX_LENGTH,
    USERNAME_COOLDOWN_DAYS,
    USERNAME_RULES_TEXT,
    isValidUsername,
} from '../lib/accountRules';

/** El nombre sin espacios de más, o null si no vale */
function cleanName(value: unknown): string | null {
    const name = typeof value === 'string' ? value.trim() : '';
    return name && name.length <= NAME_MAX_LENGTH ? name : null;
}

const NAME_ERROR = `Escribe un nombre de hasta ${NAME_MAX_LENGTH} caracteres.`;

/** Los ids del top 4, que llegan como JSON */
function readTopSongs(value: unknown): (string | null)[] | null {
    try {
        return parseTopSongs(JSON.parse(String(value)));
    } catch {
        return null;
    }
}

/** Editar perfil: `name`, `bio`, `topSongs` y, si se ha elegido otra, `photo` */
export async function saveProfile(data: FormData): Promise<ActionResult> {
    const me = await requireUser('/profile');
    const name = cleanName(data.get('name'));
    if (!name) return { error: NAME_ERROR };
    // Los formularios mandan los saltos de línea como \r\n: se cuentan como los cuenta el campo
    const bio = String(data.get('bio') ?? '').replace(/\r\n/g, '\n').trim();
    if (bio.length > BIO_MAX_LENGTH) return { error: `La biografía no puede pasar de ${BIO_MAX_LENGTH} caracteres.` };

    const topSongs = readTopSongs(data.get('topSongs'));
    if (!topSongs) return { error: ACTION_FAILED };

    const photo = data.get('photo');
    let image: string | undefined;
    if (photo instanceof File) {
        if (!canStoreAvatars()) return { error: 'Ahora mismo no se puede cambiar la foto.' };
        if (!(await canUserDo('avatar', me.id))) return { error: 'Has cambiado la foto demasiadas veces. Vuelve a probar mañana.' };
        const cleaned = await cleanAvatar(photo);
        if (!cleaned) return { error: 'Esa foto no vale. Prueba con otra.' };
        if (!(await canStoreMoreAvatars())) return { error: 'Ahora mismo no se puede cambiar la foto.' };
        try {
            image = await uploadAvatar(cleaned);
        } catch (error) {
            console.error('No se ha podido subir la foto de perfil', error);
            return { error: 'No se ha podido subir la foto. Vuelve a intentarlo en un momento.' };
        }
    }

    try {
        // El nombre completo va entero en `name`: el formulario tiene un solo campo
        await db.batch([
            db.update(user).set({ name, lastName: null, bio, ...(image && { image }) }).where(eq(user.id, me.id)),
            ...replaceTopSongs(me.id, topSongs),
        ]);
    } catch (error) {
        console.error('No se ha podido guardar el perfil', error);
        if (image) await deleteAvatar(image);
        return { error: ACTION_FAILED };
    }
    if (image) await deleteAvatar(me.image);
    after(() => copyTopCovers(topSongs));
    refresh();
    return {};
}

export async function saveName(value: string): Promise<ActionResult> {
    const me = await requireUser('/settings');
    const name = cleanName(value);
    if (!name) return { error: NAME_ERROR };
    await db.update(user).set({ name, lastName: null }).where(eq(user.id, me.id));
    refresh();
    return {};
}

export async function saveUsername(value: string): Promise<ActionResult> {
    const me = await requireUser('/settings');
    if (typeof value !== 'string' || !isValidUsername(value)) return { error: USERNAME_RULES_TEXT };
    const username = value.toLowerCase();
    if (username === me.username) return {};
    try {
        // La espera se comprueba en la misma consulta: dos cambios a la vez no se la pueden saltar
        const changed = await db
            .update(user)
            .set({ username, displayUsername: username, usernameChangedAt: new Date() })
            .where(and(eq(user.id, me.id), or(isNull(user.usernameChangedAt), lt(user.usernameChangedAt, usernameCooldownLimit()))))
            .returning({ id: user.id });
        if (changed.length === 0) return { error: `Solo puedes cambiarlo cada ${USERNAME_COOLDOWN_DAYS} días.` };
    } catch (error) {
        // 23505: valor repetido en una columna única
        const { cause } = error as { cause?: { code?: string } };
        if (cause?.code === '23505') return { error: 'Ese nombre de usuario ya está cogido. Prueba con otro.' };
        throw error;
    }
    refresh();
    return {};
}

export async function savePrivacy(value: string): Promise<ActionResult> {
    const me = await requireUser('/settings');
    if (value !== 'publica' && value !== 'privada') return { error: ACTION_FAILED };
    await db.batch([
        db.update(user).set({ privacy: value }).where(eq(user.id, me.id)),
        // Al hacerla pública ya no hay nada que aceptar: quien lo había pedido pasa a seguirle
        ...(value === 'publica'
            ? [
                db.update(follow).set({ status: 'aceptada' }).where(and(eq(follow.followingId, me.id), eq(follow.status, 'pendiente'))),
                db.delete(notification).where(and(eq(notification.userId, me.id), eq(notification.type, 'solicitud'))),
            ]
            : []),
    ]);
    refresh();
    return {};
}

export async function saveShowFullName(on: boolean): Promise<ActionResult> {
    const me = await requireUser('/settings');
    if (typeof on !== 'boolean') return { error: ACTION_FAILED };
    await db.update(user).set({ showFullName: on }).where(eq(user.id, me.id));
    refresh();
    return {};
}

export async function saveNotification(key: keyof NotificationPrefs, channel: 'bell' | 'email', on: boolean): Promise<ActionResult> {
    const me = await requireUser('/settings');
    const isKnown = Object.hasOwn(DEFAULT_NOTIFICATION_PREFS, key) && (channel === 'bell' || channel === 'email');
    if (!isKnown || typeof on !== 'boolean') return { error: ACTION_FAILED };
    // Solo se cambia ese aviso: los demás pueden haberse tocado desde otro dispositivo
    const path = `{${key},${channel}}`;
    await db
        .update(user)
        .set({ notificationPrefs: sql`jsonb_set(${user.notificationPrefs}, ${path}::text[], ${JSON.stringify(on)}::jsonb)` })
        .where(eq(user.id, me.id));
    refresh();
    return {};
}

/**
 * Cierra la cuenta; a los 30 días se borra del todo. `confirmation` es la contraseña o, si la cuenta no tiene
 * (entra con Google), el nombre de usuario
 */
export async function deleteAccount(confirmation: string, deleteContent: boolean): Promise<ActionResult> {
    const me = await requireUser('/settings');
    if (typeof confirmation !== 'string' || typeof deleteContent !== 'boolean') return { error: ACTION_FAILED };
    // La web se quedaría sin nadie que la administre
    if (me.isAdmin) return { error: 'Una cuenta de administrador no se puede eliminar desde aquí.' };

    if ((await getPasswordChangedOn(me.id)) !== null) {
        if (!confirmation) return { error: 'Escribe tu contraseña.' };
        if (!(await canUserDo('deleteAccount', me.id))) return { error: 'Has hecho demasiados intentos. Espera unos minutos y vuelve a probar.' };
        try {
            await auth.api.verifyPassword({ body: { password: confirmation }, headers: await headers() });
        } catch (error) {
            if (error instanceof APIError && error.status === 'BAD_REQUEST') return { error: 'La contraseña no es correcta.' };
            throw error;
        }
    } else if (confirmation.trim().replace(/^@/, '').toLowerCase() !== me.username) {
        return { error: 'Ese no es tu nombre de usuario.' };
    }

    await closeAccount(me.id, deleteContent);
    return {};
}
