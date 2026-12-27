import { Suspense } from 'react';
import Link from 'next/link';
import { getComments } from '@/lib/comments';
import { getReview } from '@/lib/reviews';
import { getSessionUser } from '@/lib/session';
import ReviewView from './ReviewView';
import { reviewMetadata } from '@/lib/seo';

export const generateMetadata = async ({ params }: { params: Promise<{ id: string }> }) => reviewMetadata((await params).id);

interface ReviewPageProps {
    params: Promise<{ id: string }>;
    /** ?comentarios=2: cuántas tandas; ?comentario=id: el del enlace, que se carga aunque sea antiguo */
    searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default function SingleReviewPage(props: ReviewPageProps) {
    // Con cacheComponents, los params y la sesión solo se conocen en runtime, así que van dentro de un Suspense
    return (
        <Suspense
            fallback={
                <div className="helper-wrapper">
                    <span className="helper-text">Cargando RVW...</span>
                </div>
            }
        >
            <ReviewRoute {...props} />
        </Suspense>
    );
}

async function ReviewRoute({ params, searchParams }: ReviewPageProps) {
    const [{ id }, { comentarios, comentario }, viewer] = await Promise.all([params, searchParams, getSessionUser()]);
    const review = await getReview(id, viewer?.id ?? null);
    if (!review) {
        // Lo mismo si existe pero es de una cuenta privada: no se dice que está ahí
        return (
            <div className="helper-wrapper">
                <span className="helper-text">RVW no encontrada</span>
                <Link href="/feed" className="custom-button primary helper-link">Volver al feed</Link>
            </div>
        );
    }
    const batches = typeof comentarios === 'string' && /^[1-9]\d?$/.test(comentarios) ? Number(comentarios) : 1;
    const focusId = typeof comentario === 'string' ? comentario : undefined;
    const { comments, nextBatch } = await getComments(id, viewer?.id ?? null, batches, focusId);
    // key: al pasar a otra RVW o a otro comentario, el estado (respuesta abierta, texto escrito) empieza de cero
    return (
        <ReviewView
            key={`${id} ${focusId ?? ''}`}
            review={review}
            comments={comments}
            moreCommentsHref={nextBatch === null ? null : `/reviews/${id}?comentarios=${nextBatch}${focusId ? `&comentario=${encodeURIComponent(focusId)}` : ''}`}
        />
    );
}
