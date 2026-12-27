import type { Metadata } from 'next';
import { Suspense } from 'react';
import { requireMember } from '@/lib/session';
import { getFollowers } from '@/lib/users';
import { readFollowPage, type FollowSearchParams } from '../../lib/followPages';
import FollowsView from './FollowsView';
import { NO_INDEX } from '@/lib/seo';

export const metadata: Metadata = { title: 'Tus seguidores', robots: NO_INDEX };

export default function FollowersPage({ searchParams }: { searchParams: FollowSearchParams }) {
    // Con cacheComponents, la sesión y la URL solo se conocen en runtime, así que van dentro de un Suspense
    return (
        <Suspense fallback={null}>
            <Followers searchParams={searchParams} />
        </Suspense>
    );
}

async function Followers({ searchParams }: { searchParams: FollowSearchParams }) {
    const me = await requireMember('/profile/followers');
    const { limit, slice } = await readFollowPage(searchParams, '/profile/followers');
    return (
        <FollowsView
            tab="followers"
            title="Tus seguidores"
            followersHref="/profile/followers"
            followingHref="/profile/following"
            {...slice(await getFollowers(me.id, me.id, limit))}
            canRemove
            listLabel="Tus seguidores"
            empty="Aún no te sigue nadie."
        />
    );
}
