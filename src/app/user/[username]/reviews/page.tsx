import '../../../profile/reviews/reviews.css';
import { Suspense } from 'react';
import Rvw from '../../../../../components/Rvw/Rvw';
import { getReviewsBy } from '@/lib/reviews';
import ReviewsList from '../../../profile/reviews/ReviewsList';
import { toReviewCard } from '../../../lib/reviewCard';
import { readReviewPage, REVIEWS_PER_PAGE, type ReviewSearchParams } from '../../../lib/reviewPages';
import { userHref } from '../../../lib/users';
import { loadVisibleProfile, type UserParams } from '../loadProfile';
import { userMetadata } from '@/lib/seo';

export const generateMetadata = userMetadata('RVWs de ');

interface PageProps {
    params: UserParams;
    searchParams: ReviewSearchParams;
}

export default function UserReviewsPage(props: PageProps) {
    // Con cacheComponents, los params solo se conocen en runtime, así que van dentro de un Suspense
    return (
        <Suspense fallback={null}>
            <UserReviewsRoute {...props} />
        </Suspense>
    );
}

async function UserReviewsRoute({ params, searchParams }: PageProps) {
    const { profile, viewerId } = await loadVisibleProfile(params, '/profile/reviews');
    const { username } = profile;
    const current = await readReviewPage(searchParams, profile.stats.rvws);
    const reviews = await getReviewsBy(profile.id, viewerId, {
        sort: current.sort,
        limit: REVIEWS_PER_PAGE,
        offset: (current.page - 1) * REVIEWS_PER_PAGE,
    });
    return (
        <main className="reviews-page-container">
            <h1 className="page-title reviews-page-title"><Rvw>RVWS</Rvw> de {username}</h1>
            <ReviewsList
                {...current}
                reviews={reviews.map(toReviewCard)}
                basePath={`${userHref(username)}/reviews`}
                paginationLabel={`Paginación de las RVWs de ${username}`}
                empty={<>{username} aún no ha escrito ninguna <Rvw>RVW</Rvw>.</>}
            />
        </main>
    );
}
