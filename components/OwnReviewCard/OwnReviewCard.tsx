'use client';

import type { ReviewCardData } from '@/app/lib/reviewCard';
import { useModal } from '@/context/ModalContext';
import ReviewBigCard from '../ReviewBigCard/ReviewBigCard';

/** Una RVW del usuario de la sesión en su perfil: con Editar y Eliminar en el menú ⋮ */
export default function OwnReviewCard({ review }: { review: ReviewCardData }) {
    const { openEdit, openDelete } = useModal();
    const { editable, id, author, ...card } = review;
    return (
        <ReviewBigCard
            {...card}
            href={`/reviews/${id}`}
            reviewId={id}
            username={author}
            ownReview
            canFav
            profile
            onEdit={editable && (() => openEdit(editable))}
            onDelete={editable && (() => openDelete(editable))}
        />
    );
}
