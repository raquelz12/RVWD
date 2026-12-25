import { Suspense } from 'react';
import { canStoreAvatars } from '@/lib/avatars';
import { requireUser } from '@/lib/session';
import { countMyReviews, getMyReviews } from '@/lib/reviews';
import { getTopSongs } from '@/lib/topSongs';
import { toReviewCard } from '../lib/reviewCard';
import ProfileView from './ProfileView';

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
    const { id, username, fullName, bio, image } = await requireUser('/profile');
    const [topSongs, reviews, reviewCount] = await Promise.all([
        getTopSongs(id),
        getMyReviews(id, { limit: PROFILE_REVIEWS }),
        countMyReviews(id),
    ]);
    return (
        <ProfileView
            user={{ username: `@${username}`, name: fullName, bio, avatarUrl: image ?? '/default-avatar.svg', topSongs }}
            canChangePhoto={canStoreAvatars()}
            reviews={reviews.map(toReviewCard)}
            reviewCount={reviewCount}
        />
    );
}
