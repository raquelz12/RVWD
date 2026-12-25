'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { deleteReview } from '@/app/reviews/actions';
import type { EditableReview } from '@/app/lib/reviewRules';
import { tryAction } from '@/lib/tryAction';
import Button from '../../Button/Button';
import Modal from '../../Modal/Modal';
import Rvw from '../../Rvw/Rvw';
import '@/styles/forms.css';
import './DeleteReviewModal.css';

interface DeleteReviewModalProps {
    isOpen: boolean;
    onClose: () => void;
    review: EditableReview | null;
}

export default function DeleteReviewModal({ isOpen, onClose, review }: DeleteReviewModalProps) {
    const router = useRouter();
    const [error, setError] = useState('');
    const [pending, startDeleting] = useTransition();

    if (!review) return null;

    const close = () => {
        setError('');
        onClose();
    };

    const confirm = () => startDeleting(async () => {
        const result = await tryAction(deleteReview(review.reviewId));
        if (result.error) {
            setError(result.error);
            return;
        }
        close();
        // Su propia página ya no existe
        if (window.location.pathname === `/reviews/${review.reviewId}`) router.replace('/profile/reviews');
        router.refresh();
    });

    return (
        <Modal isOpen={isOpen} onClose={close} labelledBy="delete-review-title">
            <div className="modal-header">
                <h2 id="delete-review-title" className="section-title">¿Eliminar tu <Rvw>RVW</Rvw>?</h2>
                <p>
                    Tu <Rvw>RVW</Rvw> de {review.target.title} dejará de verse, con sus comentarios y favs. No podrás recuperarla.
                </p>
            </div>
            {error && <p className="form-error" role="alert">{error}</p>}
            <div className="delete-review-actions">
                <Button type="button" variant="text" onClick={close} disabled={pending}>Cancelar</Button>
                <Button type="button" variant="primary" onClick={confirm} disabled={pending}>
                    {pending ? 'Eliminando…' : 'Eliminar'}
                </Button>
            </div>
        </Modal>
    );
}
