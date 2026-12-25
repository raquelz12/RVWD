'use client';

// Una página de las RVWs de un perfil, con orden y paginación en la URL.
// La usan /profile/reviews (las tuyas) y /user/[username]/reviews (las de otro usuario)

import './reviews.css';
import type { ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import Select from '../../../../components/Select/Select';
import OwnReviewCard from '../../../../components/OwnReviewCard/OwnReviewCard';
import ReviewBigCard from '../../../../components/ReviewBigCard/ReviewBigCard';
import type { ReviewCardData } from '../../lib/reviewCard';
import { DEFAULT_SORT, SORT_OPTIONS, type ReviewPage } from '../../lib/reviewPages';

interface ReviewsListProps extends ReviewPage {
    /** Solo las de esta página */
    reviews: ReviewCardData[];
    /** Ruta de la página, sin parámetros (p. ej. /profile/reviews) */
    basePath: string;
    /** Son las RVWs del usuario de la sesión: menú de RVW propia y "Tu nota" */
    own?: boolean;
    /** Lo que se enseña si no hay ninguna */
    empty: ReactNode;
    /** Texto para lectores de pantalla de la paginación */
    paginationLabel: string;
}

export default function ReviewsList({ reviews, sort, page, totalPages, basePath, own = false, empty, paginationLabel }: ReviewsListProps) {
    const router = useRouter();

    /* URL con solo lo que no es el valor por defecto: basePath, ?page=2, ?orden=alta_nota... */
    const buildUrl = (newPage: number, newSort: string) => {
        const params = new URLSearchParams();
        if (newSort !== DEFAULT_SORT) params.set('orden', newSort);
        if (newPage > 1) params.set('page', String(newPage));
        const query = params.toString();
        return query ? `${basePath}?${query}` : basePath;
    };

    // Al cambiar el orden se vuelve a la página 1; al cambiar de página se sube arriba (scroll por defecto)
    const handleSortChange = (newSort: string) => router.replace(buildUrl(1, newSort), { scroll: false });
    const goToPage = (newPage: number) => router.replace(buildUrl(newPage, sort));

    if (reviews.length === 0) return <p className="reviews-page-empty">{empty}</p>;

    return (
        <>
            <Select
                options={[...SORT_OPTIONS]}
                value={sort}
                onChange={handleSortChange}
                placeholder="Ordenar por..."
            />
            <ul className="reviews-page-list">
                {reviews.map((review) => {
                    if (own) return <li key={review.id}><OwnReviewCard review={review} /></li>;
                    const { id, author, editable: _editable, ...card } = review;
                    return (
                        <li key={id}>
                            <ReviewBigCard {...card} href={`/reviews/${id}`} reviewId={id} username={author} canFav profile />
                        </li>
                    );
                })}
            </ul>
            {totalPages > 1 && (
                <nav className="reviews-page-pagination" aria-label={paginationLabel}>
                    <button
                        type="button"
                        className="reviews-page-pagination-btn"
                        onClick={() => goToPage(page - 1)}
                        disabled={page === 1}
                    >
                        Anterior
                    </button>
                    <span className="reviews-page-pagination-info" aria-live="polite">
                        Página {page} de {totalPages}
                    </span>
                    <button
                        type="button"
                        className="reviews-page-pagination-btn"
                        onClick={() => goToPage(page + 1)}
                        disabled={page === totalPages}
                    >
                        Siguiente
                    </button>
                </nav>
            )}
        </>
    );
}
