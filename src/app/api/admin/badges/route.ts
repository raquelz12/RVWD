// Lo que marca el menú de admin: denuncias sin resolver y mensajes abiertos sin leer
import { countUnreadInbox } from '@/lib/admin/inbox';
import { countPendingReports } from '@/lib/admin/reports';
import { getSessionUser } from '@/lib/session';

export async function GET() {
    const me = await getSessionUser();
    if (!me?.isAdmin) return new Response(null, { status: 404 });
    const [pending, unread] = await Promise.all([countPendingReports(), countUnreadInbox()]);
    return Response.json({ pendingReports: pending, unreadInbox: unread.contacto + unread.sugerencia }, { headers: { 'Cache-Control': 'no-store' } });
}
