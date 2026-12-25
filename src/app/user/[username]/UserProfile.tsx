'use client';

// Perfil de otro usuario: lo mismo que /profile pero sin editar, con Seguir y Denunciar.
// Reutiliza las clases de profile.css y top-songs.css; lo propio de esta página está en user.css

import Link from 'next/link';
import '@/styles/top-songs.css';
import '@/styles/status-page.css';
import '../../profile/profile.css';
import './user.css';
import MediaCard from '../../../../components/MediaCard/MediaCard';
import ReviewBigCard from '../../../../components/ReviewBigCard/ReviewBigCard';
import Carousel from '../../../../components/Carousel/Carousel';
import ProfileStats from '../../../../components/ProfileStats/ProfileStats';
import MoreMenu, { type MoreMenuItem } from '../../../../components/MoreMenu/MoreMenu';
import FollowButton from '../../../../components/FollowButton/FollowButton';
import Rvw from '../../../../components/Rvw/Rvw';
import { useModal } from '@/context/ModalContext';
import { followersHref, followingHref, userHref, type ProfileUser } from '../../lib/users';
import type { ReviewCardData } from '../../lib/reviewCard';

/** reviews: solo las últimas */
export default function UserProfile({ user, reviews }: { user: ProfileUser; reviews: ReviewCardData[] }) {
    const { openReport } = useModal();

    // Solo el @usuario: ni foto, ni nombre, ni botones
    if (!user.isActive) {
        return (
            <div className="status-page">
                <h1 className="page-title user-profile-unavailable-title">{user.username}</h1>
                <p className="status-description">Esta cuenta está desactivada.</p>
            </div>
        );
    }

    const { canSee } = user;
    const profileHref = userHref(user.username);
    const reviewsHref = `${profileHref}/reviews`;

    const menuItems: MoreMenuItem[] = [
        { label: 'Copiar enlace', copyPath: profileHref },
        'divider',
        {
            label: 'Denunciar perfil',
            danger: true,
            onClick: () => openReport({ type: 'Perfil', id: user.id, author: user.username }),
        },
    ];

    const renderSongSlots = () =>
        user.topSongs.map((song, index) => (
            <div key={`song-slot-${index}`} className="song-slot-container">
                {song ? (
                    <div className="filled-slot">
                        <MediaCard
                            title={song.title}
                            type="cancion"
                            artist={song.subtitle}
                            imageUrl={song.imageUrl}
                            forceShowInfo={true}
                            href={`/song/${song.id}`}
                        />
                    </div>
                ) : (
                    <div className="empty-slot">
                        <span className="empty-text-placeholder">Sin canción</span>
                    </div>
                )}
            </div>
        ));

    return (
        <div className="profile-container">
            <h1 className="page-title profile-title">Perfil de {user.username}</h1>
            <div className="profile-content">
                {/*----------------------- Datos del perfil ---------------------------- */}
                <section className="profile-info" aria-label="Datos del perfil">
                    <div className="profile-info-pic">
                        <img src={user.avatarUrl} alt={`Foto de perfil de ${user.username}`} />
                    </div>
                    <div className="profile-info-details">
                        <div className="profile-info-name">
                            <p className="profile-info-name-text">{user.name ?? user.username}</p>
                            {user.name && <p className="profile-info-username">{user.username}</p>}
                        </div>
                        <div className="profile-info-buttons">
                            <FollowButton user={user} />
                            <MoreMenu items={menuItems} label="Opciones del perfil" />
                        </div>
                        {/* Las stats se ven también en un perfil privado; sus listas, solo si puedes ver el perfil */}
                        <ProfileStats
                            className="profile-info-stats"
                            {...user.stats}
                            followersHref={canSee ? followersHref(user.username) : undefined}
                            followingHref={canSee ? followingHref(user.username) : undefined}
                        />
                        {canSee && user.bio && (
                            <div className="profile-info-bio">
                                <p className="profile-info-bio-text">{user.bio}</p>
                            </div>
                        )}
                    </div>
                </section>

                {canSee ? (
                    <>
                        {/*----------------------- Top 4 ---------------------------- */}
                        <section className="profile-top-songs" aria-labelledby="user-top-songs-title">
                            <h2 className="section-title profile-subtitle" id="user-top-songs-title">Sus top 4 canciones</h2>
                            <div className="top-songs-grid profile-top-songs-desktop">
                                {renderSongSlots()}
                            </div>
                            <div className="profile-top-songs-mobile">
                                <Carousel>
                                    {renderSongSlots()}
                                </Carousel>
                            </div>
                        </section>
                        {/*----------------------- Reseñas ---------------------------- */}
                        <section className="profile-reviews" aria-labelledby="user-reviews-title">
                            <h2 className="section-title profile-subtitle" id="user-reviews-title">Sus <Rvw>RVWS</Rvw></h2>
                            {reviews.length > 0 ? (
                                <>
                                    <ul className="profile-reviews-list">
                                        {reviews.map(({ id, author, editable: _editable, ...card }) => (
                                            <li key={id}>
                                                <ReviewBigCard {...card} href={`/reviews/${id}`} reviewId={id} username={author} canFav profile />
                                            </li>
                                        ))}
                                    </ul>
                                    {user.stats.rvws > reviews.length && (
                                        <Link href={reviewsHref} className="profile-view-all">Ver todas</Link>
                                    )}
                                </>
                            ) : (
                                <p className="user-profile-empty">
                                    {user.username} aún no ha escrito ninguna <Rvw>RVW</Rvw>.
                                </p>
                            )}
                        </section>
                    </>
                ) : (
                    <section className="user-profile-private" aria-labelledby="user-private-title">
                        <img src="/lock-solid-full.svg" alt="" className="user-profile-private-icon" />
                        <h2 className="block-title" id="user-private-title">Esta cuenta es privada</h2>
                        <p className="user-profile-private-text">
                            {user.follow === 'solicitado'
                                ? <>Has pedido seguirle. Cuando acepte, verás sus canciones favoritas y sus <Rvw>RVWS</Rvw>.</>
                                : <>Síguele para ver sus canciones favoritas y sus <Rvw>RVWS</Rvw>.</>}
                        </p>
                    </section>
                )}
            </div>
        </div>
    );
}
