import { Suspense } from 'react';
import { requireUser } from '@/lib/session';
import { getFollowRequests } from '@/lib/users';
import NotificationsView from './NotificationsView';

export default function NotificationsPage() {
    // Con cacheComponents, la sesión solo se conoce en runtime, así que va dentro de un Suspense
    return (
        <Suspense fallback={null}>
            <Notifications />
        </Suspense>
    );
}

async function Notifications() {
    const me = await requireUser('/notifications');
    return <NotificationsView requests={await getFollowRequests(me.id)} />;
}
