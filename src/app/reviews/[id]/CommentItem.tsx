'use client';

import Link from 'next/link';
import { useState } from 'react';
import Button from '../../../../components/Button/Button';
import FavButton from '../../../../components/FavButton/FavButton';
import MoreMenu, { type MoreMenuItem } from '../../../../components/MoreMenu/MoreMenu';
import { useModal } from '@/context/ModalContext';
import { addComment, updateComment } from '@/app/actions/comments';
import { formatRelativeDate } from '@/app/lib/adminFilters';
import { commentHref } from '@/app/lib/commentRules';
import { DELETED_USER } from '@/app/lib/reviewCard';
import { userHref } from '@/app/lib/users';
import type { ReviewComment } from '@/types/music';
import CommentForm from './CommentForm';

interface CommentItemProps {
    comment: ReviewComment;
    reviewId: string;
    /** pagina: escritorio y tablet; cajon: móvil. Están los dos a la vez y el CSS enseña uno */
    variant: 'pagina' | 'cajon';
    nowMinute: number | null;
    isReply?: boolean;
    onDelete: (commentId: string) => void;
}

/** Un comentario con sus respuestas debajo */
export default function CommentItem({ comment, reviewId, variant, nowMinute, isReply = false, onDelete }: CommentItemProps) {
    const { openReport } = useModal();
    const [open, setOpen] = useState<'respuesta' | 'edicion' | null>(null);
    const { id, author, isOwn } = comment;
    const inSheet = variant === 'cajon';
    const name = author ? `@${author.username}` : DELETED_USER;
    const close = () => setOpen(null);

    const menuItems: MoreMenuItem[] = [
        { label: 'Copiar enlace', copyPath: commentHref(reviewId, id) },
        ...(isOwn
            ? [
                  { label: 'Editar', onClick: () => setOpen('edicion') },
                  'divider' as const,
                  { label: 'Eliminar', danger: true, onClick: () => onDelete(id) },
              ]
            : [
                  'divider' as const,
                  { label: 'Denunciar', danger: true, onClick: () => openReport({ type: 'Comentario', id, author: name }) },
              ]),
    ];

    const nameClass = inSheet ? 'sheet-comment-author' : 'single-review-user-name';
    const authorName = author
        ? <Link href={isOwn ? '/profile' : userHref(author.username)} className={nameClass}>{name}</Link>
        : <span className={nameClass}>{name}</span>;
    const avatar = <img className={inSheet ? undefined : 'single-review-user-avatar'} src={author?.pictureUrl ?? '/default-avatar.svg'} alt="" />;
    const date = (
        <time dateTime={comment.createdAt} className={inSheet ? 'sheet-comment-date' : undefined}>
            {nowMinute === null ? '' : formatRelativeDate(comment.createdAt, nowMinute * 60_000)}
            {comment.edited && ' · editado'}
        </time>
    );
    const actions = (
        <div className={inSheet ? 'sheet-comment-actions' : 'single-review-comment-actions'}>
            <FavButton target={{ type: 'comentario', id }} initialFaved={comment.isFaved} count={comment.favs} itemLabel="este comentario" className="single-review-like-button" />
            <MoreMenu items={menuItems} label={`Opciones del comentario de ${name}`} />
        </div>
    );
    const replyButton = {
        type: 'button' as const,
        'aria-expanded': open === 'respuesta',
        onClick: () => setOpen((current) => (current === 'respuesta' ? null : 'respuesta')),
    };

    const body = comment.isDeleted ? (
        <p className="comment-deleted">Comentario eliminado</p>
    ) : (
        <>
            {inSheet ? (
                <div className="sheet-comment-user">{avatar}{authorName}{date}{actions}</div>
            ) : (
                <div className="single-review-comment-head">
                    <div className="single-review-user">
                        {avatar}
                        {authorName}
                        <div className="single-review-comment-info">
                            {date}
                            {comment.replies.length > 0 && (
                                <span>{comment.replies.length} {comment.replies.length === 1 ? 'respuesta' : 'respuestas'}</span>
                            )}
                        </div>
                    </div>
                    {actions}
                </div>
            )}
            {open === 'edicion' ? (
                // También en el cajón va la caja: en una línea se perderían los saltos de línea
                <CommentForm
                    variant="caja"
                    className="single-review-leave-reply"
                    label="Editar tu comentario"
                    placeholder="Escribe tu comentario..."
                    submitLabel="Guardar"
                    initialText={comment.text}
                    save={(text) => updateComment(id, text)}
                    onSaved={close}
                    onCancel={close}
                    autoFocus
                />
            ) : (
                <>
                    <p className={inSheet ? 'sheet-comment-text' : 'single-review-comment-text'}>{comment.text}</p>
                    {inSheet
                        ? <button className="sheet-comment-action" {...replyButton}>Responder</button>
                        : <Button variant="text" className="single-review-comment-reply-button" {...replyButton}>Responder</Button>}
                </>
            )}
            {open === 'respuesta' && (
                <CommentForm
                    variant={inSheet ? 'linea' : 'caja'}
                    className={inSheet ? 'sheet-reply-form' : 'single-review-leave-reply'}
                    label={`Responder a ${name}`}
                    placeholder="Escribe tu respuesta..."
                    submitLabel="Enviar"
                    // Una respuesta a otra va al mismo hilo: la @ dice a quién se contesta
                    initialText={isReply && author && !isOwn ? `${name} ` : ''}
                    save={(text) => addComment(reviewId, text, id)}
                    onSaved={close}
                    onCancel={close}
                    autoFocus
                />
            )}
        </>
    );

    return (
        <li
            id={inSheet ? undefined : `comentario-${id}`}
            data-comment-id={inSheet ? id : undefined}
            className={inSheet ? 'sheet-comment' : 'single-review-comment'}
        >
            {body}
            {comment.replies.length > 0 && (
                <ul className="comment-replies">
                    {comment.replies.map((reply) => (
                        <CommentItem key={reply.id} comment={reply} reviewId={reviewId} variant={variant} nowMinute={nowMinute} isReply onDelete={onDelete} />
                    ))}
                </ul>
            )}
        </li>
    );
}
