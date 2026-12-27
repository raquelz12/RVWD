import type { Metadata } from 'next';
import './reviews.css';
import { Suspense } from 'react';
import Link from 'next/link';
import Rvw from '../../../../components/Rvw/Rvw';
import { countReviewsBy, getReviewsBy } from '@/lib/reviews';
import { requireMember } from '@/lib/session';
import { toReviewCard } from '../../lib/reviewCard';
import { readReviewPage, REVIEWS_PER_PAGE, type ReviewSearchParams } from '../../lib/reviewPages';
import ReviewsList from './ReviewsList';
import { NO_INDEX } from '@/lib/seo';

export const metadata: Metadata = { title: 'Tus RVWs', robots: NO_INDEX };

export default function ReviewsPage({ searchParams }: { searchParams: ReviewSearchParams }) {
    // Con cacheComponents, la sesión y la URL solo se conocen en runtime, así que van dentro de un Suspense
    return (
        <main className="reviews-page-container">
            <h1 className="page-title reviews-page-title">Tus <Rvw>RVWS</Rvw></h1>
            <Suspense fallback={null}>
                <MyReviews searchParams={searchParams} />
            </Suspense>
        </main>
    );
}

async function MyReviews({ searchParams }: { searchParams: ReviewSearchParams }) {
    const me = await requireMember('/profile/reviews');
    const current = await readReviewPage(searchParams, await countReviewsBy(me.id));
    const reviews = await getReviewsBy(me.id, me.id, {
        sort: current.sort,
        limit: REVIEWS_PER_PAGE,
        offset: (current.page - 1) * REVIEWS_PER_PAGE,
    });
    return (
        <ReviewsList
            {...current}
            reviews={reviews.map(toReviewCard)}
            basePath="/profile/reviews"
            own
            paginationLabel="Paginación de tus RVWs"
            empty={
                <>
                    Aún no has escrito ninguna <Rvw>RVW</Rvw>.{' '}
                    <Link href="/feed" className="inline-link">Descubre música</Link>
                </>
            }
        />
    );
}
