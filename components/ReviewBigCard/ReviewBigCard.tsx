'use client';

import Link from 'next/link';
import { useState } from 'react';
import './ReviewBigCard.css';
import Score from '../Score/Score';
import FavButton from '../FavButton/FavButton';
import MoreMenu, { type MoreMenuItem } from '../MoreMenu/MoreMenu';
import { formatDate } from '@/app/lib/adminFilters';
import { useModal } from '@/context/ModalContext';
import Rvw from '../Rvw/Rvw';
import { followMenuLabel, useFollow } from '../FollowButton/useFollow';
import type { FollowState, FollowTarget } from '@/app/lib/users';

interface ReviewBigCardProps {
    username?: string;
    /** Perfil del autor: su nombre en la cabecera pasa a ser un enlace */
    userHref?: string;
    userImageUrl?: string;
    /** El autor, para poder seguirle. TODO: el feed aún pasa `followed`, que solo cambia en pantalla */
    authorTarget?: FollowTarget | null;
    followed?: boolean;
    /** Ha eliminado su cuenta: no se le puede seguir */
    authorDeleted?: boolean;
    type?: 'Álbum' | 'Canción' | 'Artista';
    title?: string;
    artist?: string;
    imageUrl?: string;
    score?: number;
    pageScore?: number;
    titleReview?: string;
    reviewText?: string;
    /** Fecha en formato AAAA-MM-DD; se enseña como DD/MM/AAAA */
    reviewDate?: string;
    /** Se ha cambiado después de publicarla */
    edited?: boolean;
    commentsCount?: number;
    favoritesCount?: number;
    /** Está entre los favoritos de quien la ve */
    isFaved?: boolean;
    /** La estrella se guarda. TODO: quitarlo cuando el feed sea real */
    canFav?: boolean;
    profile?: boolean; // Indica si la tarjeta sale solo la socre red o las dos
    /** Enseña la reseña entera en vez de cortarla a 3 líneas (página de la propia RVW) */
    fullText?: boolean;
    /** Ancla de la lista de comentarios en la misma página (p. ej. "#comentarios"):
     *  el contador de comentarios pasa a ser un enlace que baja hasta ella */
    commentsHref?: string;
    /** Si se pasa, toda la tarjeta lleva a esta ruta, pero sus botones siguen funcionando por separado
     *  (así no hay botones dentro de un enlace) */
    href?: string;
    /** Ruta del álbum / canción / artista reseñado (opción "Ir al…" del menú ⋮).
     *  Sin href (página de la propia RVW), la portada y el título también llevan a ella */
    mediaHref?: string;
    /** Ruta del artista: sin href, su nombre es un enlace */
    artistHref?: string;
    /** La reseña es del usuario: el menú enseña Editar / Eliminar (si se pasan onEdit / onDelete)
     *  en vez de Seguir / Denunciar. Sin cabecera de usuario, el menú ⋮ sale junto a la nota */
    ownReview?: boolean;
    /** Id de la reseña (para la denuncia); si no se pasa, se usa href */
    reviewId?: string;
    onEdit?: () => void;
    onDelete?: () => void;
    onClick?: () => void;
}

const FOLLOW_TEXT: Record<FollowState, string> = {
    no: 'No le sigues',
    solicitado: 'Le has pedido seguirle',
    siguiendo: 'Le sigues',
};

export const GO_TO_MEDIA: Record<NonNullable<ReviewBigCardProps['type']>, string> = {
    'Álbum': 'Ir al álbum',
    'Canción': 'Ir a la canción',
    'Artista': 'Ir al artista',
};

export default function ReviewBigCard({
    username,
    userHref,
    userImageUrl,
    authorTarget = null,
    followed,
    authorDeleted,
    type,
    title,
    artist,
    imageUrl,
    score,
    pageScore,
    titleReview,
    reviewText,
    reviewDate,
    edited,
    commentsCount,
    favoritesCount,
    isFaved,
    canFav,
    profile,
    fullText,
    commentsHref,
    href,
    mediaHref,
    artistHref,
    ownReview,
    reviewId,
    onEdit,
    onDelete,
    onClick
}: ReviewBigCardProps) {
    const { openReport, requireLogin } = useModal();
    const { state: savedFollow, toggle, error: followError, confirmation } = useFollow(authorTarget);
    const [mockFollowed, setMockFollowed] = useState(!!followed);
    const follow = authorTarget ? savedFollow : mockFollowed ? 'siguiendo' : 'no';
    const toggleFollow = authorTarget ? toggle : () => requireLogin(() => setMockFollowed((f) => !f));

    const showUserHeader = !!(userImageUrl && username && (authorTarget || ownReview || authorDeleted || followed !== undefined));

    // Opciones del menú ⋮: las de una reseña propia o las de la de otra persona
    const menuItems: MoreMenuItem[] = [
        ...(mediaHref && type ? [{ label: GO_TO_MEDIA[type], href: mediaHref }] : []),
        ...(href ? [{ label: 'Copiar enlace', copyPath: href }] : []),
        ...(ownReview
            ? [
                  // Solo las acciones que tienen función: sin onEdit / onDelete no salen
                  ...(onEdit ? [{ label: 'Editar', onClick: onEdit }] : []),
                  ...(onDelete ? ['divider' as const, { label: 'Eliminar', onClick: onDelete, danger: true }] : []),
              ]
            : [
                  // Sin cabecera (p. ej. en el perfil del autor) seguir ya está en la propia página
                  ...(showUserHeader && !authorDeleted ? [{
                      label: followMenuLabel(follow, username ?? ''),
                      onClick: toggleFollow,
                  }] : []),
                  'divider' as const,
                  {
                      label: 'Denunciar',
                      onClick: () => openReport({ type: 'RVW', id: reviewId ?? href ?? '', author: username ?? '' }),
                      danger: true,
                  },
              ]),
    ];

    // Baja con suavidad hasta los comentarios (sin animación si se pide menos movimiento)
    const scrollToComments = (e: React.MouseEvent<HTMLAnchorElement>) => {
        e.stopPropagation();
        const target = commentsHref?.startsWith('#') ? document.getElementById(commentsHref.slice(1)) : null;
        if (!target) return;
        e.preventDefault();
        const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
    };

    // Sin cabecera (p. ej. en un perfil): el menú va en la fila del título
    const showInlineMenu = !showUserHeader && menuItems.length > 0;

    // Con href la tarjeta entera ya lleva a la RVW
    const mediaLink = href ? undefined : mediaHref;
    const cover = <img src={imageUrl || '/placeholderCards.png'} alt="" />;

    return (
        <div className="review-big-card" onClick={onClick}>
            {showUserHeader && (
                <div className="review-big-card-header">
                    <div className="review-big-card-user">
                        <img src={userImageUrl} alt="" />
                        <div className="review-big-card-user-info">
                            <p className="user-name">
                                {userHref ? (
                                    <Link href={userHref} className="review-big-card-user-link">{username}</Link>
                                ) : username}
                            </p>
                            {!ownReview && !authorDeleted && (
                                <p className="user-followed">{FOLLOW_TEXT[follow]}</p>
                            )}
                        </div>
                    </div>
                    <MoreMenu items={menuItems} label="Opciones de la RVW" className="review-big-card-extra" />
                </div>
            )}
            {followError && <p className="follow-button-error" role="alert">{followError}</p>}
            {confirmation}
            <div className="review-big-card-content">
                <div className="review-big-card-image">
                    {/* Decorativa: el título, con el mismo enlace, va justo al lado */}
                    {mediaLink ? <Link href={mediaLink} tabIndex={-1} aria-hidden="true">{cover}</Link> : cover}
                </div>
                <div className="review-big-card-info">
                    <div className="review-big-card-header">
                        <div className="review-big-card-header-info">
                            <p className="review-big-card-type">{type}</p>
                            <p className="review-big-card-title">
                                {href ? (
                                    <Link href={href} className="review-big-card-link">{title}</Link>
                                ) : mediaLink ? (
                                    <Link href={mediaLink} className="review-big-card-user-link">{title}</Link>
                                ) : title}
                            </p>
                            <p className="review-big-card-artist">
                                {!href && artistHref ? (
                                    <Link href={artistHref} className="review-big-card-user-link">{artist}</Link>
                                ) : artist}
                            </p>
                        </div>
                        {profile && (
                        <div className="review-big-card-score">
                            <div className="review-big-card-score-wrapper">
                                {/* Nota de quien escribió la RVW; "RVW score" se confundía con "RVWD score" */}
                                <p className="review-big-card-score-text">{ownReview ? 'Tu nota' : 'Su nota'}</p>
                                <Score variant="red" input={false} score={parseFloat(score?.toString() || '0')} />
                            </div>
                            <div className="review-big-card-score-wrapper">
                            <p className="review-big-card-score-text">
                                    <Rvw>RVWD</Rvw> score
                                </p>
                                <Score variant="white" input={false} score={pageScore ?? '–'} />
                            </div>
                        </div>
                        ) || (
                            <div className="review-big-card-score">
                                <Score variant="red" input={false} score={parseFloat(score?.toString() || '0')} />
                            </div>
                        )}
                        {showInlineMenu && (
                            <MoreMenu items={menuItems} label="Opciones de la RVW" className="review-big-card-extra" />
                        )}
                    </div>
                    <div className={`review-big-card-review ${fullText ? 'is-full' : ''}`}>
                        <span className="title">{titleReview}</span>
                        <span className="text">{reviewText}</span>
                    </div>
                    <div className="review-big-card-footer">
                        <p>
                            {reviewDate ? formatDate(reviewDate) : null}
                            {edited && ' · editada'}
                        </p>
                        <div className="review-big-card-footer-stats">
                            {commentsHref ? (
                                <a
                                    href={commentsHref}
                                    className="review-big-card-footer-stat review-big-card-comments-link"
                                    aria-label={`Ver los ${commentsCount ?? 0} comentarios`}
                                    onClick={scrollToComments}
                                >
                                    {commentsCount} <span className="review-big-card-comments-icon" aria-hidden="true" />
                                </a>
                            ) : (
                                // Solo informa: los comentarios se ven dentro de la reseña
                                <span className="review-big-card-footer-stat" aria-label={`${commentsCount ?? 0} comentarios`}>
                                    {commentsCount} <img src="/comments-solid-full.svg" alt="" />
                                </span>
                            )}
                            <FavButton
                                target={canFav && reviewId ? { type: 'rvw', id: reviewId } : undefined}
                                initialFaved={isFaved}
                                count={favoritesCount} itemLabel="esta RVW" className="review-big-card-footer-btn" />
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
