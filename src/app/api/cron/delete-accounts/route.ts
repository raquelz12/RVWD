import { deleteExpiredAccounts } from '@/lib/accountDeletion';
import { isCronRequest } from '@/lib/cronAuth';
import { deleteOldContent } from '@/lib/contentRetention';
import { deleteOldNotifications } from '@/lib/notifications';

/** Tarea diaria: borra del todo las cuentas eliminadas hace 30 días, los avisos leídos hace 30 días y lo eliminado hace 90 */
export async function GET(request: Request) {
    if (!isCronRequest(request)) return Response.json({ error: 'No autorizado' }, { status: 401 });
    const result = await deleteExpiredAccounts();
    await deleteOldNotifications();
    await deleteOldContent();
    return Response.json(result, { status: result.failed > 0 ? 500 : 200 });
}
