import { sendDailyDigest } from '@/lib/admin/adminNotices';
import { isCronRequest } from '@/lib/cronAuth';

/** Tarea diaria: el resumen de lo pendiente, a los admin que lo quieran. A las 7 UTC: las 8 o las 9 en España */
export async function GET(request: Request) {
    if (!isCronRequest(request)) return Response.json({ error: 'No autorizado' }, { status: 401 });
    return Response.json(await sendDailyDigest());
}
