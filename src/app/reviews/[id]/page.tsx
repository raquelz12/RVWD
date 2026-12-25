import { Suspense } from 'react';
import Link from 'next/link';
import { getReview } from '@/lib/reviews';
import { getSessionUser } from '@/lib/session';
import ReviewView from './ReviewView';

type Params = Promise<{ id: string }>;

export default function SingleReviewPage({ params }: { params: Params }) {
    // Con cacheComponents, los params y la sesión solo se conocen en runtime, así que van dentro de un Suspense
    return (
        <Suspense
            fallback={
                <div className="helper-wrapper">
                    <span className="helper-text">Cargando RVW...</span>
                </div>
            }
        >
            <ReviewRoute params={params} />
        </Suspense>
    );
}

async function ReviewRoute({ params }: { params: Params }) {
    const [{ id }, viewer] = await Promise.all([params, getSessionUser()]);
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
    // key: al pasar de una RVW a otra el estado (respuesta abierta, texto escrito) empieza de cero
    return <ReviewView key={id} review={review} />;
}
