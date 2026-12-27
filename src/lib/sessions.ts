// Los dispositivos donde alguien tiene la sesión abierta. Solo para el servidor.
import 'server-only';
import { and, desc, eq, gt, ne } from 'drizzle-orm';
import { headers } from 'next/headers';
import { db } from '@/db';
import { session } from '@/db/schema';
import { auth } from './auth';
import { toDay } from './dates';

const DAY_MS = 24 * 60 * 60 * 1000;
const daysSince = (date: Date) => Math.max(0, Math.round((Date.parse(toDay(new Date())) - Date.parse(toDay(date))) / DAY_MS));

// En orden: Edge y Opera también dicen que son Chrome, y Chrome que es Safari
const BROWSERS: [RegExp, string][] = [
    [/Edg/, 'Edge'], [/OPR|Opera/, 'Opera'], [/SamsungBrowser/, 'Samsung Internet'], [/Firefox|FxiOS/, 'Firefox'], [/Chrome|CriOS/, 'Chrome'], [/Safari/, 'Safari'],
];
const SYSTEMS: [RegExp, string][] = [
    [/iPhone/, 'iPhone'], [/iPad/, 'iPad'], [/Android/, 'Android'], [/Windows/, 'Windows'], [/Macintosh|Mac OS/, 'Mac'], [/CrOS/, 'Chromebook'], [/Linux/, 'Linux'],
];

/** "Chrome en Windows", a partir de lo que dice el navegador */
function deviceName(userAgent: string | null): string {
    const find = (list: [RegExp, string][]) => list.find(([pattern]) => pattern.test(userAgent ?? ''))?.[1];
    const browser = find(BROWSERS);
    const system = find(SYSTEMS);
    if (browser && system) return `${browser} en ${system}`;
    return browser ?? system ?? 'Dispositivo desconocido';
}

const currentSessionId = async () => (await auth.api.getSession({ headers: await headers() }))?.session.id ?? '';

/** Esta la primera y luego las más recientes. La última actividad la apunta Better Auth, como mucho una vez al día */
export async function getSessions(userId: string) {
    const [rows, currentId] = await Promise.all([
        db.select({ id: session.id, userAgent: session.userAgent, updatedAt: session.updatedAt }).from(session)
            .where(and(eq(session.userId, userId), gt(session.expiresAt, new Date()))).orderBy(desc(session.updatedAt)),
        currentSessionId(),
    ]);
    return rows
        .map(({ id, userAgent, updatedAt }) => ({
            id,
            device: deviceName(userAgent),
            daysAgo: id === currentId ? 0 : daysSince(updatedAt),
            current: id === currentId,
        }))
        .sort((a, b) => Number(b.current) - Number(a.current));
}

export async function deleteOtherSessions(userId: string): Promise<void> {
    await db.delete(session).where(and(eq(session.userId, userId), ne(session.id, await currentSessionId())));
}
