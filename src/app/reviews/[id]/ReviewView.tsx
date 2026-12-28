'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import ReviewBigCard, { GO_TO_MEDIA } from '../../../../components/ReviewBigCard/ReviewBigCard';
import ArtistNames from '../../../../components/ArtistNames/ArtistNames';
import Button from '../../../../components/Button/Button';
import Score from '../../../../components/Score/Score';
import FavButton from '../../../../components/FavButton/FavButton';
import BottomSheet from '../../../../components/BottomSheet/BottomSheet';
import MoreMenu, { type MoreMenuItem } from '../../../../components/MoreMenu/MoreMenu';
import Rvw from '../../../../components/Rvw/Rvw';
import { useModal } from '@/context/ModalContext';
import { addComment } from '@/app/actions/comments';
import { formatDate } from '@/app/lib/adminFilters';
import { useCurrentUser } from '@/lib/useCurrentUser';
import { useNowMinute } from '@/app/lib/useNowMinute';
import { followMenuLabel, useFollow } from '../../../../components/FollowButton/useFollow';
import { authorHref, authorTarget, toReviewCard } from '@/app/lib/reviewCard';
import type { Review, ReviewComment } from '@/types/music';
import '@/styles/media-detail.css';
import CommentForm from './CommentForm';
import CommentItem from './CommentItem';
import DeleteCommentModal from './DeleteCommentModal';
import './review.css';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;


interface ReviewViewProps {
    review: Review;
    /** Los de las tandas cargadas, los más recientes primero */
    comments: ReviewComment[];
    /** Para cargar más; null si están todos */
    moreCommentsHref: string | null;
}

export default function ReviewView({ review, comments, moreCommentsHref }: ReviewViewProps) {
    const reviewId = review.id;
    const router = useRouter();
    const { openReport, requireLogin, openEdit, openDelete } = useModal();
    const { user } = useCurrentUser();
    // Con la sesión iniciada, quien comenta
    const me = user && { name: `@${user.username}`, image: user.image ?? '/default-avatar.svg' };
    const ownReview = review.isOwn;
    const { editable, id: _id, author, ...card } = toReviewCard(review);
    const profileHref = authorHref(review);
    const authorImage = review.author?.pictureUrl ?? '/default-avatar.svg';
    const { target } = review;
    const nowMinute = useNowMinute();

    const [isCommentsOpen, setIsCommentsOpen] = useState(false);
    const [deletingId, setDeletingId] = useState<string | null>(null);
    // Para el menú de móvil; en escritorio lo lleva la propia ReviewBigCard
    const follow = useFollow(authorTarget(review));

    const closeComments = useCallback(() => setIsCommentsOpen(false), [setIsCommentsOpen]);

    // Si se llega sin historial (enlace copiado, pestaña nueva), "Volver" lleva al feed
    const goBack = () => {
        if (window.history.length > 1) router.back();
        else router.push('/feed');
    };

    // Enlace a un comentario (#comentario-id): en escritorio se baja hasta él; en móvil se abre el cajón en él
    useEffect(() => {
        const match = window.location.hash.match(/^#comentario-([\w-]+)$/);
        if (!match) return;
        if (!window.matchMedia('(max-width: 768px)').matches) {
            document.getElementById(`comentario-${match[1]}`)?.scrollIntoView();
            return;
        }
        // En el siguiente frame: se abre el cajón y se baja la lista hasta el comentario
        const frame = requestAnimationFrame(() => {
            setIsCommentsOpen(true);
            const item = document.querySelector<HTMLElement>(`[data-comment-id="${match[1]}"]`);
            const list = item?.closest<HTMLElement>('.bottom-sheet-body');
            if (item && list) list.scrollTop = item.offsetTop - list.offsetTop;
        });
        return () => cancelAnimationFrame(frame);
    }, []);

    // Menú ⋮ de la RVW en móvil: las mismas opciones que el de ReviewBigCard en escritorio
    const reviewMenuItems: MoreMenuItem[] = [
        { label: GO_TO_MEDIA[card.type], href: card.mediaHref },
        { label: 'Copiar enlace', copyPath: `/reviews/${reviewId}` },
        ...(editable
            ? [
                  { label: 'Editar', onClick: () => openEdit(editable) },
                  'divider' as const,
                  { label: 'Eliminar', onClick: () => openDelete(editable), danger: true },
              ]
            : [
                  ...(review.author ? [{
                      label: followMenuLabel(follow.state, author),
                      onClick: follow.toggle,
                  }] : []),
                  'divider' as const,
                  {
                      label: 'Denunciar',
                      danger: true,
                      onClick: () => openReport({ type: 'rvw', id: reviewId, author }),
                  },
              ]),
    ];

    const authorBadge = (
        <>
            <img src={authorImage} alt="" />
            <span>{author}</span>
        </>
    );

    const commentsTitle = plural(review.stats.comments, 'comentario', 'comentarios');
    const commentForm = {
        label: 'Escribe un comentario',
        placeholder: 'Deja un comentario...',
        save: (text: string) => addComment(reviewId, text, null),
    };
    const renderComments = (variant: 'pagina' | 'cajon') => (
        <>
            {comments.map((comment) => (
                <CommentItem key={comment.id} comment={comment} reviewId={reviewId} variant={variant} nowMinute={nowMinute} onDelete={setDeletingId} />
            ))}
        </>
    );
    const moreComments = moreCommentsHref && (
        <Link href={moreCommentsHref} scroll={false} className="custom-button outline comments-more">Ver más comentarios</Link>
    );

    return (
        <div className="single-review-page-container">
            {/* =========================================
                VISTA DE ESCRITORIO Y TABLET (se oculta en móvil)
                ========================================= */}
            <div className="desktop-review-view">
                <div className="single-review-header">
                    <Button className="single-review-back-button" variant="text" type="button" onClick={goBack}>
                        ‹ Volver
                    </Button>
                </div>
                <div className="single-review-column">
                    <h1 className="page-title">
                        {ownReview ? (
                            <>Tu <Rvw>RVW</Rvw></>
                        ) : (
                            <>La <Rvw>RVW</Rvw> de {author}</>
                        )}
                    </h1>
                    <ReviewBigCard
                        {...card}
                        username={author}
                        userHref={profileHref}
                        userImageUrl={authorImage}
                        authorDeleted={!review.author}
                        authorTarget={authorTarget(review)}
                        ownReview={ownReview}
                        reviewId={reviewId}
                        onEdit={editable && (() => openEdit(editable))}
                        onDelete={editable && (() => openDelete(editable))}
                        profile
                        fullText
                        commentsHref="#comentarios"
                    />

                    <CommentForm {...commentForm} variant="caja" submitLabel="Comentar" className="single-review-leave-comment">
                        <div className="single-review-user">
                            <img className="single-review-user-avatar" src={me?.image ?? '/default-avatar.svg'} alt="" />
                            {me && <span className="single-review-user-name">{me.name}</span>}
                        </div>
                    </CommentForm>

                    <section id="comentarios" className="single-review-comments" aria-labelledby="single-review-comments-title">
                        <h2 id="single-review-comments-title" className="section-title">{commentsTitle}</h2>
                        <ul className="single-review-comments-list">{renderComments('pagina')}</ul>
                        {moreComments}
                    </section>
                </div>
            </div>

            {/* =========================================
                VISTA MÓVIL INMERSIVA (se oculta en escritorio y tablet)
                ========================================= */}
            <div className="mobile-review-view">
                <div className="mobile-hero-section">
                    <img src={card.imageUrl} alt="" className="mobile-hero-bg" />

                    <div className="mobile-hero-top-bar">
                        {profileHref ? (
                            <Link href={profileHref} className="mobile-hero-user-badge">{authorBadge}</Link>
                        ) : (
                            <span className="mobile-hero-user-badge">{authorBadge}</span>
                        )}
                        <button type="button" className="single-review-back-btn" onClick={goBack} aria-label="Volver">‹</button>
                    </div>

                    <div className="mobile-hero-info">
                        <div className="mobile-hero-title-group">
                            <h1><Link href={card.mediaHref} className="mobile-hero-link">{card.title}</Link></h1>
                            {target.artist && (
                                <p><ArtistNames names={target.artistNames ?? target.artist.name} artists={[target.artist]} linkClassName="mobile-hero-link" /></p>
                            )}
                        </div>
                    </div>
                </div>

                <div className="mobile-scores-section">
                    <div className="mobile-score-item">
                        <Score score={card.pageScore ?? '–'} variant="white" input={false} />
                        <span><Rvw>RVWD</Rvw> score</span>
                    </div>
                    <div className="mobile-score-item">
                        <Score score={card.score} variant="red" input={false} />
                        <span>{ownReview ? 'Tu nota' : 'Su nota'}</span>
                    </div>
                </div>

                <div className="mobile-review-body">
                    <div className="mobile-review-body-head">
                        <h2 className="section-title">{card.titleReview}</h2>
                        <div className="mobile-review-actions">
                            <FavButton target={{ type: 'rvw', id: reviewId }} initialFaved={review.isFaved} count={card.favoritesCount} itemLabel="esta RVW" className="single-review-like-button" />
                            <MoreMenu items={reviewMenuItems} label="Opciones de la RVW" />
                        </div>
                    </div>
                    {follow.error && <p className="follow-button-error" role="alert">{follow.error}</p>}
                    {follow.confirmation}
                    <p className="mobile-review-text">{card.reviewText}</p>
                    <p className="mobile-review-date">{formatDate(card.reviewDate)}{card.edited && ' · editada'}</p>
                </div>

                <button
                    type="button"
                    className="mobile-open-comments-btn"
                    aria-haspopup="dialog"
                    onClick={() => setIsCommentsOpen(true)}
                >
                    Comentarios ({card.commentsCount})
                    <img src="/comments-solid-full.svg" alt="" />
                </button>
            </div>

            <BottomSheet
                open={isCommentsOpen}
                onClose={closeComments}
                title={commentsTitle}
                className="review-comments-sheet"
                closeAboveWidth={768}
                footer={
                    <CommentForm {...commentForm} variant="linea" submitLabel="Enviar comentario" className="sheet-comment-form">
                        <img src={me?.image ?? '/default-avatar.svg'} alt="" />
                    </CommentForm>
                }
            >
                {comments.length === 0 && <p className="comments-empty">Todavía no hay comentarios.</p>}
                <ul className="sheet-comments-list">{renderComments('cajon')}</ul>
                {moreComments}
            </BottomSheet>
            <DeleteCommentModal commentId={deletingId} onClose={() => setDeletingId(null)} />
        </div>
    );
}
