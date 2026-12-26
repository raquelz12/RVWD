'use client';

import { useState, useTransition } from 'react';
import Button from '../../../../components/Button/Button';
import Modal from '../../../../components/Modal/Modal';
import { deleteComment } from '@/app/actions/comments';
import { tryAction } from '@/lib/tryAction';
import '@/styles/forms.css';
import '../../../../components/modals/DeleteReviewModal/DeleteReviewModal.css';

/** commentId: el que se va a eliminar, o null si está cerrado */
export default function DeleteCommentModal({ commentId, onClose }: { commentId: string | null; onClose: () => void }) {
    const [error, setError] = useState('');
    const [pending, startDeleting] = useTransition();

    const close = () => {
        setError('');
        onClose();
    };
    const confirm = () => startDeleting(async () => {
        if (!commentId) return;
        const result = await tryAction(deleteComment(commentId));
        if (result.error) setError(result.error);
        else close();
    });

    return (
        <Modal isOpen={commentId !== null} onClose={close} labelledBy="delete-comment-title">
            <div className="modal-header">
                <h2 id="delete-comment-title" className="section-title">¿Eliminar tu comentario?</h2>
                <p>Dejará de verse y no podrás recuperarlo. Si tiene respuestas, esas se quedan.</p>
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
