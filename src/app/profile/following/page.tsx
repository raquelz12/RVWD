import type { Metadata } from 'next';
import { Suspense } from 'react';
import { requireMember } from '@/lib/session';
import { getFollowing } from '@/lib/users';
import { readFollowPage, type FollowSearchParams } from '../../lib/followPages';
import FollowsView from '../followers/FollowsView';
import { NO_INDEX } from '@/lib/seo';

export const metadata: Metadata = { title: 'A quién sigues', robots: NO_INDEX };

export default function FollowingPage({ searchParams }: { searchParams: FollowSearchParams }) {
    // Con cacheComponents, la sesión y la URL solo se conocen en runtime, así que van dentro de un Suspense
    return (
        <Suspense fallback={null}>
            <Following searchParams={searchParams} />
        </Suspense>
    );
}

async function Following({ searchParams }: { searchParams: FollowSearchParams }) {
    const me = await requireMember('/profile/following');
    const { limit, slice } = await readFollowPage(searchParams, '/profile/following');
    return (
        <FollowsView
            tab="following"
            title="A quién sigues"
            followersHref="/profile/followers"
            followingHref="/profile/following"
            {...slice(await getFollowing(me.id, me.id, limit))}
            listLabel="Usuarios a los que sigues"
            empty="Aún no sigues a nadie. Usa el buscador para encontrar a otros usuarios."
        />
    );
}
