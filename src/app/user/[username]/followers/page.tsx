import { Suspense } from 'react';
import { getFollowers } from '@/lib/users';
import FollowsView from '../../../profile/followers/FollowsView';
import { readFollowPage, type FollowSearchParams } from '../../../lib/followPages';
import { followersHref, followingHref } from '../../../lib/users';
import { loadVisibleProfile, type UserParams } from '../loadProfile';
import { userMetadata } from '@/lib/seo';

export const generateMetadata = userMetadata('Seguidores de ');

interface PageProps {
    params: UserParams;
    searchParams: FollowSearchParams;
}

export default function UserFollowersPage(props: PageProps) {
    // Con cacheComponents, los params solo se conocen en runtime, así que van dentro de un Suspense
    return (
        <Suspense fallback={null}>
            <UserFollowersRoute {...props} />
        </Suspense>
    );
}

async function UserFollowersRoute({ params, searchParams }: PageProps) {
    const { profile, viewerId } = await loadVisibleProfile(params, '/profile/followers');
    const { username } = profile;
    const { limit, slice } = await readFollowPage(searchParams, followersHref(username));
    return (
        <FollowsView
            tab="followers"
            title={`Seguidores de ${username}`}
            followersHref={followersHref(username)}
            followingHref={followingHref(username)}
            {...slice(await getFollowers(profile.id, viewerId, limit))}
            listLabel={`Seguidores de ${username}`}
            empty={`${username} aún no tiene seguidores.`}
        />
    );
}
