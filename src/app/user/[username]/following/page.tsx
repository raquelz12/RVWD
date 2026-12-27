import { Suspense } from 'react';
import { getFollowing } from '@/lib/users';
import FollowsView from '../../../profile/followers/FollowsView';
import { readFollowPage, type FollowSearchParams } from '../../../lib/followPages';
import { followersHref, followingHref } from '../../../lib/users';
import { loadVisibleProfile, type UserParams } from '../loadProfile';
import { userMetadata } from '@/lib/seo';

export const generateMetadata = userMetadata('A quién sigue ');

interface PageProps {
    params: UserParams;
    searchParams: FollowSearchParams;
}

export default function UserFollowingPage(props: PageProps) {
    // Con cacheComponents, los params solo se conocen en runtime, así que van dentro de un Suspense
    return (
        <Suspense fallback={null}>
            <UserFollowingRoute {...props} />
        </Suspense>
    );
}

async function UserFollowingRoute({ params, searchParams }: PageProps) {
    const { profile, viewerId } = await loadVisibleProfile(params, '/profile/following');
    const { username } = profile;
    const { limit, slice } = await readFollowPage(searchParams, followingHref(username));
    return (
        <FollowsView
            tab="following"
            title={`A quién sigue ${username}`}
            followersHref={followersHref(username)}
            followingHref={followingHref(username)}
            {...slice(await getFollowing(profile.id, viewerId, limit))}
            listLabel={`Usuarios a los que sigue ${username}`}
            empty={`${username} aún no sigue a nadie.`}
        />
    );
}
