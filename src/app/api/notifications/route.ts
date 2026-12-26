// Lo que enseña la campana: los últimos avisos y cuántos hay sin leer
import type { NotificationsResponse } from '@/app/lib/notifications';
import { countUnread, getNotifications } from '@/lib/notifications';
import { getSessionUser } from '@/lib/session';

const IN_BELL = 6;

export async function GET() {
    const me = await getSessionUser();
    if (!me || me.deactivatedAt) return new Response(null, { status: 401 });
    const [items, unread] = await Promise.all([getNotifications(me.id, IN_BELL, { withRequests: true }), countUnread(me.id)]);
    const body: NotificationsResponse = { items, unread };
    return Response.json(body, { headers: { 'Cache-Control': 'no-store' } });
}
