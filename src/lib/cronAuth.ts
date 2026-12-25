// Solo para el servidor.
import 'server-only';
import { createHash, timingSafeEqual } from 'node:crypto';

const hash = (value: string) => createHash('sha256').update(value).digest();

/** Las tareas diarias (vercel.json): Vercel manda CRON_SECRET en la cabecera; sin esa clave no se ejecutan */
export function isCronRequest(request: Request): boolean {
    const secret = process.env.CRON_SECRET;
    const sent = request.headers.get('authorization') ?? '';
    return !!secret && timingSafeEqual(hash(sent), hash(`Bearer ${secret}`));
}
