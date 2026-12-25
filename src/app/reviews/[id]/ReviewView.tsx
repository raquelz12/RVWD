'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import ReviewBigCard, { GO_TO_MEDIA } from '../../../../components/ReviewBigCard/ReviewBigCard';
import Button from '../../../../components/Button/Button';
import TextArea from '../../../../components/TextArea/TextArea';
import Score from '../../../../components/Score/Score';
import Input from '../../../../components/Input/Input';
import FavButton from '../../../../components/FavButton/FavButton';
import BottomSheet from '../../../../components/BottomSheet/BottomSheet';
import MoreMenu, { type MoreMenuItem } from '../../../../components/MoreMenu/MoreMenu';
import Rvw from '../../../../components/Rvw/Rvw';
import { useModal } from '@/context/ModalContext';
import { formatDate, formatRelativeDate } from '@/app/lib/adminFilters';
import { useCurrentUser } from '@/lib/useCurrentUser';
import { useNowMinute } from '@/app/lib/useNowMinute';
import { userHref } from '@/app/lib/users';
import { followMenuLabel, useFollow } from '../../../../components/FollowButton/useFollow';
import { authorHref, authorTarget, mediaHref, toReviewCard } from '@/app/lib/reviewCard';
import type { Review } from '@/types/music';
import '@/styles/media-detail.css';
import './review.css';

const COMMENT_MAX = 500;

interface ReviewComment {
    id: number;
    author: string;
    avatar: string;
    date: string;
    text: string;
    favs: number;
    replies: number;
}

// TODO: los comentarios vendrán del backend (paso 5, última parte)
const COMMENTS: ReviewComment[] = [];

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;


function CommentDate({ iso, nowMinute, className }: { iso: string; nowMinute: number | null; className?: string }) {
    return (
        <time dateTime={iso} className={className}>
            {nowMinute === null ? '' : formatRelativeDate(iso, nowMinute * 60_000)}
        </time>
    );
}

export default function ReviewView({ review }: { review: Review }) {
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

    const [commentText, setCommentText] = useState('');
    const [replyText, setReplyText] = useState('');
    const [activeReplyId, setActiveReplyId] = useState<number | null>(null);
    const [isCommentsOpen, setIsCommentsOpen] = useState(false);
    // Para el menú de móvil; en escritorio lo lleva la propia ReviewBigCard
    const follow = useFollow(authorTarget(review));

    const closeComments = useCallback(() => setIsCommentsOpen(false), [setIsCommentsOpen]);

    // Si se llega sin historial (enlace copiado, pestaña nueva), "Volver" lleva al feed
    const goBack = () => {
        if (window.history.length > 1) router.back();
        else router.push('/feed');
    };

    const toggleReplyBox = (commentId: number) => {
        setReplyText('');
        setActiveReplyId((current) => (current === commentId ? null : commentId));
    };

    const closeReply = () => {
        setActiveReplyId(null);
        setReplyText('');
    };

    // Escape cierra la caja de respuesta (y no llega al cajón de comentarios)
    const handleReplyKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'Escape') {
            e.stopPropagation();
            closeReply();
        }
    };

    // TODO: enviar el comentario / la respuesta cuando haya backend
    const submitComment = (e: React.FormEvent) => {
        e.preventDefault();
        requireLogin(() => {});
    };
    const submitReply = submitComment;

    // Enlace a un comentario (#comentario-N): en escritorio se baja hasta él; en móvil se abre el cajón en él
    useEffect(() => {
        const match = window.location.hash.match(/^#comentario-(\d+)$/);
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

    // Opciones del menú ⋮ de un comentario: las de uno propio o las de uno de otra persona
    // TODO: editar / eliminar cuando haya backend
    const commentMenuItems = (comment: ReviewComment): MoreMenuItem[] =>
        comment.author === me?.name
            ? [{ label: 'Editar' }, 'divider', { label: 'Eliminar', danger: true }]
            : [
                  { label: 'Copiar enlace', copyPath: `/reviews/${reviewId}#comentario-${comment.id}` },
                  'divider',
                  {
                      label: 'Denunciar',
                      danger: true,
                      onClick: () => openReport({ type: 'Comentario', id: String(comment.id), author: comment.author }),
                  },
              ];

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
                      onClick: () => openReport({ type: 'RVW', id: reviewId, author }),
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
    const canComment = commentText.trim().length > 0;
    const canReply = replyText.trim().length > 0;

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
                        canFav
                        ownReview={ownReview}
                        reviewId={reviewId}
                        onEdit={editable && (() => openEdit(editable))}
                        onDelete={editable && (() => openDelete(editable))}
                        profile
                        fullText
                        commentsHref="#comentarios"
                    />

                    <form className="single-review-leave-comment" onSubmit={submitComment}>
                        <div className="single-review-user">
                            <img className="single-review-user-avatar" src={me?.image ?? '/default-avatar.svg'} alt="" />
                            {me && <span className="single-review-user-name">{me.name}</span>}
                        </div>
                        <TextArea
                            aria-label="Escribe un comentario"
                            placeholder="Deja un comentario..."
                            maxLength={COMMENT_MAX}
                            value={commentText}
                            onChange={(e) => setCommentText(e.target.value)}
                        />
                        <div className="single-review-comment-footer">
                            <span className="single-review-comment-length">
                                {commentText.length}/{COMMENT_MAX}
                            </span>
                            <Button variant="primary" type="submit" disabled={!canComment}>
                                Comentar
                            </Button>
                        </div>
                    </form>

                    <section id="comentarios" className="single-review-comments" aria-labelledby="single-review-comments-title">
                        <h2 id="single-review-comments-title" className="section-title">{commentsTitle}</h2>
                        <ul className="single-review-comments-list">
                            {COMMENTS.map((comment) => {
                                const isReplying = activeReplyId === comment.id;
                                return (
                                    <li key={comment.id} id={`comentario-${comment.id}`} className="single-review-comment">
                                        <div className="single-review-comment-head">
                                            <div className="single-review-user">
                                                <img className="single-review-user-avatar" src={comment.avatar} alt="" />
                                                <Link href={userHref(comment.author)} className="single-review-user-name">{comment.author}</Link>
                                                <div className="single-review-comment-info">
                                                    <CommentDate iso={comment.date} nowMinute={nowMinute} />
                                                    <span>{plural(comment.replies, 'respuesta', 'respuestas')}</span>
                                                </div>
                                            </div>
                                            <div className="single-review-comment-actions">
                                                <FavButton count={comment.favs} itemLabel="este comentario" className="single-review-like-button" />
                                                <MoreMenu items={commentMenuItems(comment)} label="Opciones del comentario" />
                                            </div>
                                        </div>
                                        <p className="single-review-comment-text">{comment.text}</p>
                                        <Button
                                            variant="text"
                                            type="button"
                                            className="single-review-comment-reply-button"
                                            aria-expanded={isReplying}
                                            onClick={() => toggleReplyBox(comment.id)}
                                        >
                                            Responder
                                        </Button>
                                        {isReplying && (
                                            <form className="single-review-leave-reply" onSubmit={submitReply} onKeyDown={handleReplyKeyDown}>
                                                <TextArea
                                                    aria-label={`Responder a ${comment.author}`}
                                                    placeholder="Escribe tu respuesta..."
                                                    maxLength={COMMENT_MAX}
                                                    value={replyText}
                                                    onChange={(e) => setReplyText(e.target.value)}
                                                    autoFocus
                                                />
                                                <div className="single-review-comment-footer">
                                                    <Button variant="text" type="button" onClick={closeReply}>Cancelar</Button>
                                                    <Button variant="primary" type="submit" disabled={!canReply}>Enviar</Button>
                                                </div>
                                            </form>
                                        )}
                                    </li>
                                );
                            })}
                        </ul>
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
                                <p><Link href={mediaHref('artista', target.artist.id)} className="mobile-hero-link">{target.artist.name}</Link></p>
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
                    <form className="sheet-comment-form" onSubmit={submitComment}>
                        <img src={me?.image ?? '/default-avatar.svg'} alt="" />
                        <div className="sheet-input-pill">
                            <Input
                                type="text"
                                aria-label="Escribe un comentario"
                                placeholder="Deja un comentario..."
                                maxLength={COMMENT_MAX}
                                value={commentText}
                                onChange={(e) => setCommentText(e.target.value)}
                            />
                            <button type="submit" className="sheet-send-btn" aria-label="Enviar comentario" disabled={!canComment}>
                                <img src="/paper-plane-regular-full.svg" alt="" />
                            </button>
                        </div>
                    </form>
                }
            >
                <ul className="sheet-comments-list">
                    {COMMENTS.map((comment) => {
                        const isReplying = activeReplyId === comment.id;
                        return (
                            <li key={comment.id} data-comment-id={comment.id} className="sheet-comment">
                                <div className="sheet-comment-user">
                                    <img src={comment.avatar} alt="" />
                                    <Link href={userHref(comment.author)} className="sheet-comment-author">{comment.author}</Link>
                                    <CommentDate iso={comment.date} nowMinute={nowMinute} className="sheet-comment-date" />
                                    <div className="sheet-comment-actions">
                                        <FavButton count={comment.favs} itemLabel="este comentario" className="single-review-like-button" />
                                        <MoreMenu items={commentMenuItems(comment)} label="Opciones del comentario" />
                                    </div>
                                </div>
                                <p className="sheet-comment-text">{comment.text}</p>
                                <button
                                    type="button"
                                    className="sheet-comment-action"
                                    aria-expanded={isReplying}
                                    onClick={() => toggleReplyBox(comment.id)}
                                >
                                    Responder
                                </button>
                                {isReplying && (
                                    <form className="sheet-input-pill reply" onSubmit={submitReply} onKeyDown={handleReplyKeyDown}>
                                        <Input
                                            type="text"
                                            aria-label={`Responder a ${comment.author}`}
                                            placeholder="Escribe tu respuesta..."
                                            maxLength={COMMENT_MAX}
                                            value={replyText}
                                            onChange={(e) => setReplyText(e.target.value)}
                                            autoFocus
                                        />
                                        <button type="submit" className="sheet-send-btn" aria-label="Enviar respuesta" disabled={!canReply}>
                                            <img src="/paper-plane-regular-full.svg" alt="" />
                                        </button>
                                    </form>
                                )}
                            </li>
                        );
                    })}
                </ul>
            </BottomSheet>
        </div>
    );
}
