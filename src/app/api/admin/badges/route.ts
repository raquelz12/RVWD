// Lo que marca el menú de admin: denuncias sin resolver y mensajes sin leer
import { countInbox } from '@/lib/admin/inbox';
import { countReports } from '@/lib/admin/reports';
import { getSessionUser } from '@/lib/session';

export async function GET() {
    const me = await getSessionUser();
    if (!me?.isAdmin) return new Response(null, { status: 404 });
    const [{ pending }, { unread }] = await Promise.all([countReports(), countInbox()]);
    return Response.json({ pendingReports: pending, unreadInbox: unread.contacto + unread.sugerencia }, { headers: { 'Cache-Control': 'no-store' } });
}
