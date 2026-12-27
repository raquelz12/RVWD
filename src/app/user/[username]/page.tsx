import { Suspense } from 'react';
import { getReviewsBy } from '@/lib/reviews';
import { toReviewCard } from '../../lib/reviewCard';
import { loadProfile, type UserParams } from './loadProfile';
import UserProfile from './UserProfile';
import { userMetadata } from '@/lib/seo';

export const generateMetadata = userMetadata();

/** Las RVWs que se enseñan aquí; el resto, en "Ver todas" */
const PROFILE_REVIEWS = 2;

export default function UserPage({ params }: { params: UserParams }) {
    // Con cacheComponents, los params solo se conocen en runtime, así que van dentro de un Suspense
    return (
        <Suspense fallback={null}>
            <UserRoute params={params} />
        </Suspense>
    );
}

async function UserRoute({ params }: { params: UserParams }) {
    // Tu propio perfil se ve (y se edita) en /profile
    const { profile, viewerId } = await loadProfile(params, '/profile');
    const reviews = profile.canSee ? await getReviewsBy(profile.id, viewerId, { limit: PROFILE_REVIEWS }) : [];
    // key: al pasar de un perfil a otro el estado empieza de cero
    return <UserProfile key={profile.id} user={profile} reviews={reviews.map(toReviewCard)} />;
}
