// Página de seguidores / seguidos: título, pestañas (cada una con su URL) y la lista.
// La usan las cuatro rutas: /profile/followers, /profile/following y las de /user/[username]

import type { ReactNode } from 'react';
import './follows.css';
import Tabs from '../../../../components/Tabs/Tabs';
import FollowList from './FollowList';
import Link from 'next/link';
import type { FollowListUser } from '../../lib/users';

export type FollowsTab = 'followers' | 'following';

interface FollowsViewProps {
    tab: FollowsTab;
    title: ReactNode;
    /** Rutas de las dos pestañas */
    followersHref: string;
    followingHref: string;
    users: FollowListUser[];
    /** Si quedan más */
    moreHref?: string;
    canRemove?: boolean;
    empty: ReactNode;
    listLabel: string;
}

export default function FollowsView({ tab, title, followersHref, followingHref, users, moreHref, canRemove, empty, listLabel }: FollowsViewProps) {
    return (
        <main className="follows-page">
            <h1 className="page-title follows-title">{title}</h1>
            <Tabs
                label="Seguidores y seguidos"
                currentTab={tab}
                tabs={[
                    { id: 'followers', label: 'Seguidores', href: followersHref },
                    { id: 'following', label: 'Siguiendo', href: followingHref },
                ]}
            />
            <FollowList users={users} canRemove={canRemove} empty={empty} label={listLabel} />
            {moreHref && <Link href={moreHref} scroll={false} replace className="inline-link follows-more">Ver más</Link>}
        </main>
    );
}
