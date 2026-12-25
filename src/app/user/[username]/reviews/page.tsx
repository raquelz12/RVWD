import '../../../profile/reviews/reviews.css';
import { Suspense } from 'react';
import { notFound, redirect } from 'next/navigation';
import Rvw from '../../../../../components/Rvw/Rvw';
import ReviewsList from '../../../profile/reviews/ReviewsList';
import { reviewsBy, type UserReview } from '../../../lib/mockReviews';
import { readReviewPage, REVIEWS_PER_PAGE, type ReviewSearchParams, type ReviewSort } from '../../../lib/reviewPages';
import { canSeeProfile, findPublicUser, isSessionUser, slugFromParam, userHref } from '../../../lib/publicUsers';

type Params = Promise<{ username: string }>;

// TODO: ordenar y paginar en la base de datos cuando los perfiles sean reales, como en /profile/reviews
const SORTERS: Record<ReviewSort, (a: UserReview, b: UserReview) => number> = {
    recientes: (a, b) => b.reviewDate.localeCompare(a.reviewDate),
    antiguas: (a, b) => a.reviewDate.localeCompare(b.reviewDate),
    alta_nota: (a, b) => b.score - a.score,
    baja_nota: (a, b) => a.score - b.score,
};

export default function UserReviewsPage({ params, searchParams }: { params: Params; searchParams: ReviewSearchParams }) {
    // Con cacheComponents, los params solo se conocen en runtime, así que van dentro de un Suspense
    return (
        <Suspense fallback={null}>
            <UserReviewsRoute params={params} searchParams={searchParams} />
        </Suspense>
    );
}

async function UserReviewsRoute({ params, searchParams }: { params: Params; searchParams: ReviewSearchParams }) {
    const slug = slugFromParam((await params).username);
    if (isSessionUser(slug)) redirect('/profile/reviews');
    const user = findPublicUser(slug);
    if (!user) notFound();
    // Privada sin seguirle o desactivada: lo que se puede ver está en su perfil
    if (!canSeeProfile(user)) redirect(userHref(user.username));

    const profileHref = userHref(user.username);
    const all = reviewsBy(user.username);
    const current = await readReviewPage(searchParams, all.length);
    const start = (current.page - 1) * REVIEWS_PER_PAGE;
    return (
        <main className="reviews-page-container">
            <h1 className="page-title reviews-page-title"><Rvw>RVWS</Rvw> de {user.username}</h1>
            <ReviewsList
                {...current}
                reviews={[...all].sort(SORTERS[current.sort]).slice(start, start + REVIEWS_PER_PAGE)}
                basePath={`${profileHref}/reviews`}
                paginationLabel={`Paginación de las RVWs de ${user.username}`}
                empty={<>{user.username} aún no ha escrito ninguna <Rvw>RVW</Rvw>.</>}
            />
        </main>
    );
}
