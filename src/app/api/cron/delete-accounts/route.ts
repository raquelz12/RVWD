import { createHash, timingSafeEqual } from 'node:crypto';
import { deleteExpiredAccounts } from '@/lib/accountDeletion';

const hash = (value: string) => createHash('sha256').update(value).digest();

/** Tarea diaria (vercel.json). Vercel manda CRON_SECRET en la cabecera; sin esa clave no se ejecuta */
export async function GET(request: Request) {
    const secret = process.env.CRON_SECRET;
    const sent = request.headers.get('authorization') ?? '';
    if (!secret || !timingSafeEqual(hash(sent), hash(`Bearer ${secret}`))) {
        return Response.json({ error: 'No autorizado' }, { status: 401 });
    }
    const result = await deleteExpiredAccounts();
    return Response.json(result, { status: result.failed > 0 ? 500 : 200 });
}
