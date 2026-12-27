// Cuántas veces se puede hacer algo en un rato. Se cuenta en la base de datos: en la memoria, cada copia de la web
// llevaría su propia cuenta. Solo para el servidor.
import 'server-only';
import { createHmac } from 'node:crypto';
import { lt, sql } from 'drizzle-orm';
import { getIP } from 'better-auth/api';
import { headers } from 'next/headers';
import { db } from '@/db';
import { rateLimit } from '@/db/schema';

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** window: en segundos, desde el primer intento */
export interface Rule { window: number; max: number }

/** Por conexión, en las rutas de Better Auth. Las que no están siguen con sus límites de siempre */
export const AUTH_LIMITS: Record<string, Rule | false> = {
    // Se pide en cada página: no se cuenta, sería otra consulta cada vez
    '/get-session': false,
    '/sign-in/email': { window: 15 * MINUTE, max: 10 },
    '/sign-in/username': { window: 15 * MINUTE, max: 10 },
    // También cuentan los intentos con el usuario ya cogido
    '/sign-up/email': { window: HOUR, max: 10 },
    '/change-password': { window: 15 * MINUTE, max: 5 },
    // Los que mandan un correo
    '/request-password-reset': { window: 15 * MINUTE, max: 3 },
    '/send-verification-email': { window: 15 * MINUTE, max: 3 },
    '/change-email': { window: 15 * MINUTE, max: 3 },
};

const ACTION_LIMITS = {
    /** RVWs, comentarios y denuncias, también al editar. Por cuenta */
    publish: { window: MINUTE, max: 10 },
    /** Buscar en MusicBrainz, que solo deja una petición por segundo para toda la web. Por cuenta o, sin sesión, por conexión */
    musicSearch: { window: MINUTE, max: 20 },
    /** Contraseña al eliminar la cuenta. Por cuenta */
    deleteAccount: { window: 15 * MINUTE, max: 5 },
    /** Contacto y sugerencias. Por conexión */
    inbox: { window: HOUR, max: 5 },
} satisfies Record<string, Rule>;

export const TOO_MANY = 'Vas muy rápido. Espera un poco y vuelve a probar.';

/** Con la clave de las sesiones: sin ella, de la huella no se puede sacar la IP */
const fingerprint = (key: string) => createHmac('sha256', process.env.BETTER_AUTH_SECRET ?? '').update(key).digest('base64url');

/** Apunta un intento y dice si se puede. Si falla la base de datos, se puede: que un contador no deje la web sin login */
export async function consume(key: string, { window, max }: Rule): Promise<{ allowed: boolean; retryAfter: number | null }> {
    try {
        const resetsAt = sql`now() + ${window}::int * interval '1 second'`;
        const isOver = sql`rate_limit.resets_at <= now()`;
        // En una sola consulta: varios intentos a la vez no se la pueden saltar
        const { rows } = await db.execute<{ count: number; wait: number }>(sql`
            insert into rate_limit (key, count, resets_at) values (${fingerprint(key)}, 1, ${resetsAt})
            on conflict (key) do update set
                count = case when ${isOver} then 1 else rate_limit.count + 1 end,
                resets_at = case when ${isOver} then ${resetsAt} else rate_limit.resets_at end
            returning count, ceil(extract(epoch from resets_at - now()))::int as wait`);
        const [{ count, wait }] = rows;
        return count <= max ? { allowed: true, retryAfter: null } : { allowed: false, retryAfter: wait };
    } catch (error) {
        console.error('No se han podido contar los intentos', error);
        return { allowed: true, retryAfter: null };
    }
}

/** Better Auth usa esta clave cuando no sabe la IP: es la misma para todo el mundo */
const UNKNOWN_IP = 'no-trusted-ip';
const SHARED_FACTOR = 20;

/** Para Better Auth, que calcula la IP y la ruta (src/lib/auth.ts) */
export const authRateLimitStorage = {
    consume: (key: string, rule: Rule) =>
        // Compartida entre todos: con el límite de una persona, unos pocos dejarían sin entrar a los demás
        consume(`auth ${key}`, key.startsWith(UNKNOWN_IP) ? { ...rule, max: rule.max * SHARED_FACTOR } : rule),
};

/** false si esa cuenta ya lo ha hecho demasiadas veces */
export const canUserDo = async (action: keyof typeof ACTION_LIMITS, userId: string): Promise<boolean> =>
    (await consume(`${action} ${userId}`, ACTION_LIMITS[action])).allowed;

/** Lo mismo por conexión, para quien puede no tener cuenta. Si no se sabe la IP, se puede */
export async function canConnectionDo(action: keyof typeof ACTION_LIMITS): Promise<boolean> {
    const ip = getIP(await headers(), {});
    return ip === null || (await consume(`${action} ip ${ip}`, ACTION_LIMITS[action])).allowed;
}

/** Avisos por correo al día. Gmail solo deja mandar unos 500, y ahí van también los de confirmar el email o cambiar la contraseña */
const NOTICE_EMAILS = { perReceiver: 5, perActor: 20, total: 200 };

/** false si ya se le ha avisado hoy de lo mismo (poner y quitar un fav) o si se ha llegado a alguno de los máximos */
export async function canEmailNotice(userId: string, actorId: string, what: string): Promise<boolean> {
    const limits: [string, number][] = [
        [`aviso ${userId} ${actorId} ${what}`, 1],
        [`avisos de ${actorId}`, NOTICE_EMAILS.perActor],
        [`avisos para ${userId}`, NOTICE_EMAILS.perReceiver],
        ['avisos', NOTICE_EMAILS.total],
    ];
    // En orden: lo que se para en uno no gasta los siguientes
    for (const [key, max] of limits) if (!(await consume(key, { window: DAY, max })).allowed) return false;
    return true;
}

/** Tarea diaria: los que ya no cuentan */
export async function deleteOldLimits(): Promise<void> {
    await db.delete(rateLimit).where(lt(rateLimit.resetsAt, sql`now()`));
}
