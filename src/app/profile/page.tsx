import type { Metadata } from 'next';
import { Suspense } from 'react';
import { canStoreAvatars } from '@/lib/avatars';
import { requireMember } from '@/lib/session';
import { countReviewsBy, getReviewsBy } from '@/lib/reviews';
import { getTopSongs } from '@/lib/topSongs';
import { getFollowCounts } from '@/lib/users';
import { toReviewCard } from '../lib/reviewCard';
import ProfileView from './ProfileView';
import { NO_INDEX } from '@/lib/seo';

export const metadata: Metadata = { title: 'Tu perfil', robots: NO_INDEX };

/** Las RVWs que se enseñan aquí; el resto, en /profile/reviews */
const PROFILE_REVIEWS = 2;

export default function ProfilePage() {
    // Con cacheComponents, la sesión solo se conoce en runtime, así que va dentro de un Suspense
    return (
        <Suspense fallback={null}>
            <Profile />
        </Suspense>
    );
}

async function Profile() {
    const { id, username, fullName, bio, image } = await requireMember('/profile');
    const [topSongs, reviews, reviewCount, follows] = await Promise.all([
        getTopSongs(id),
        getReviewsBy(id, id, { limit: PROFILE_REVIEWS }),
        countReviewsBy(id),
        getFollowCounts(id),
    ]);
    return (
        <ProfileView
            user={{ username: `@${username}`, name: fullName, bio, avatarUrl: image ?? '/default-avatar.svg', topSongs }}
            canChangePhoto={canStoreAvatars()}
            reviews={reviews.map(toReviewCard)}
            reviewCount={reviewCount}
            follows={follows}
        />
    );
}
