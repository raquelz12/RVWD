import type { Metadata } from 'next';
import { Suspense } from 'react';
import { getNotifications } from '@/lib/notifications';
import { requireUser } from '@/lib/session';
import { getFollowRequests } from '@/lib/users';
import NotificationsView from './NotificationsView';
import { NO_INDEX } from '@/lib/seo';

export const metadata: Metadata = { title: 'Notificaciones', robots: NO_INDEX };

const PER_BATCH = 30;
const RECENT_MS = 30 * 24 * 60 * 60 * 1000;

interface NotificationsPageProps {
    /** ?ver=2: cuántas tandas */
    searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default function NotificationsPage(props: NotificationsPageProps) {
    // Con cacheComponents, la sesión solo se conoce en runtime, así que va dentro de un Suspense
    return (
        <Suspense fallback={null}>
            <Notifications {...props} />
        </Suspense>
    );
}

async function Notifications({ searchParams }: NotificationsPageProps) {
    const me = await requireUser('/notifications');
    const { ver } = await searchParams;
    const batches = typeof ver === 'string' && /^[1-9]\d?$/.test(ver) ? Number(ver) : 1;
    const shown = batches * PER_BATCH;
    const [found, requests] = await Promise.all([
        // Una más, para saber si quedan
        getNotifications(me.id, shown + 1, { withRequests: false }),
        getFollowRequests(me.id),
    ]);
    const items = found.slice(0, shown);
    const limit = new Date(new Date().getTime() - RECENT_MS).toISOString();
    return (
        <NotificationsView
            recent={items.filter((item) => item.date >= limit)}
            older={items.filter((item) => item.date < limit)}
            requests={requests}
            moreHref={found.length > shown ? `/notifications?ver=${batches + 1}` : null}
        />
    );
}
