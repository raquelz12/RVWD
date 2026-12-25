'use client';

import { Fragment, useState, ReactNode } from 'react';
import Link from 'next/link';
import Button from '../../../../components/Button/Button';
import Score from '../../../../components/Score/Score';
import './artist.css';
import MediaCard from '../../../../components/MediaCard/MediaCard';
import ReviewMediaCard from '../../../../components/ReviewMediaCard/ReviewMediaCard';
import Carousel from '../../../../components/Carousel/Carousel';
import ProfileStats from '../../../../components/ProfileStats/ProfileStats';
import Breadcrumbs from '../../../../components/Breadcrumbs/Breadcrumbs';
import { generateBreadcrumbs } from '@/utils/breadcrumbs';
import type { Artist } from '@/types/music';
import PictureCredit from '../../../../components/PictureCredit/PictureCredit';
import FavButton from '../../../../components/FavButton/FavButton';
import Rvw from '../../../../components/Rvw/Rvw';
import { useModal } from '@/context/ModalContext';
import { NO_RVWS, PRIVATE_RVWS } from '@/app/lib/reviewCard';

interface CardSection {
    key: string;
    title: ReactNode;
    cards: { key: string | number; node: ReactNode }[];
    /** Lo que se dice si no hay tarjetas; sin texto, no sale la sección */
    empty?: string;
}

/** "Top álbumes" solo si alguno tiene nota: si no, no hay ningún top */
const topTitle = (items: { score: number | null }[], top: string, plain: string) =>
    items.some((item) => item.score !== null) ? top : plain;

export default function ArtistView({ artist }: { artist: Artist }) {
    const { openAdd } = useModal();
    // Maqueta hasta que haya backend: solo cambia en local
    const [isFollowed, setIsFollowed] = useState(false);
    const [notify, setNotify] = useState(false);

    const breadcrumbs = generateBreadcrumbs('artist', artist);

    const toggleFollow = () => {
        // Sin seguir no hay avisos
        if (isFollowed) setNotify(false);
        setIsFollowed(!isFollowed);
    };

    const sections: CardSection[] = [
        {
            key: 'rvws',
            title: <>Top <Rvw>RVWS</Rvw></>,
            cards: artist.topRvws.map((review) => ({
                key: review.id,
                node: <ReviewMediaCard review={review} />,
            })),
            empty: artist.stats.rvws > 0 ? PRIVATE_RVWS : NO_RVWS,
        },
        {
            key: 'albums',
            title: topTitle(artist.albums, 'Top álbumes', 'Últimos álbumes'),
            cards: artist.albums.map((album) => ({
                key: album.id,
                node: (
                    <MediaCard
                        href={`/album/${album.id}`}
                        type={album.type}
                        title={album.name}
                        artist={artist.name}
                        imageUrl={album.coverUrl}
                        score={album.score ?? undefined}
                        forceShowInfo={true}
                        scoreType="white"
                    />
                ),
            })),
        },
        {
            key: 'singles',
            title: topTitle(artist.singles, 'Top singles', 'Últimos singles'),
            cards: artist.singles.map((single) => ({
                key: single.id,
                node: (
                    <MediaCard
                        href={`/album/${single.id}`}
                        type={single.type}
                        title={single.name}
                        artist={artist.name}
                        imageUrl={single.coverUrl}
                        score={single.score ?? undefined}
                        forceShowInfo={true}
                        scoreType="white"
                    />
                ),
            })),
        },
        {
            key: 'songs',
            title: topTitle(artist.songs, 'Top canciones', 'Canciones'),
            cards: artist.songs.map((song) => ({
                key: song.id,
                node: (
                    <MediaCard
                        href={`/song/${song.id}`}
                        type="cancion"
                        title={song.name}
                        artist={artist.name}
                        imageUrl={song.coverUrl}
                        score={song.score ?? undefined}
                        forceShowInfo={true}
                        scoreType="white"
                    />
                ),
            })),
        },
    ].filter((section) => section.cards.length > 0 || section.empty);

    // Las dos vistas (escritorio y móvil) comparten el estado de seguir y avisos
    const nameRow = (
        <div className="media-name-row">
            <h1 className="page-title media-title">{artist.name}</h1>
            <div className="media-title-actions">
                <FavButton itemLabel={artist.name} className="title-fav-btn" />
                <button
                    type="button"
                    className="bell-button"
                    aria-pressed={notify}
                    aria-label={notify ? `Dejar de avisarme de novedades de ${artist.name}` : `Avisarme de novedades de ${artist.name}`}
                    title={isFollowed ? undefined : 'Sigue al artista para activar los avisos'}
                    disabled={!isFollowed}
                    onClick={() => setNotify(!notify)}
                >
                    <span className="bell-button-icon" aria-hidden="true" />
                </button>
            </div>
        </div>
    );

    const scoreBlock = (
        <div className="score-block">
            <span className="score-label"><Rvw>RVWD</Rvw> score</span>
            <Score score={artist.score ?? '–'} variant="white" input={false} />
        </div>
    );

    const stats = (
        <ProfileStats
            followers={artist.stats.followers}
            favs={artist.stats.favs}
            rvws={artist.stats.rvws}
        />
    );

    const actions = (
        <div className="artist-actions">
            <Button variant="primary" className="artist-follow-btn" aria-pressed={isFollowed} onClick={toggleFollow}>
                {isFollowed ? 'Siguiendo' : 'Seguir'}
            </Button>
            <Button variant="primary" className="rvw-action-btn" onClick={() => openAdd({ type: 'artista', id: artist.id, title: artist.name, subtitle: 'Artista', imageUrl: artist.pictureUrl })}>
                <Rvw>RVW</Rvw>
            </Button>
        </div>
    );

    const credit = artist.pictureCredit && <PictureCredit credit={artist.pictureCredit} />;

    return (
        <div className="artist-page-container">
            <Breadcrumbs items={breadcrumbs} />

            {/* Escritorio y tablet */}
            <div className="desktop-artist-view">
                <div className="artist-header-desktop">
                    {/* Decorativa: el nombre ya va en el h1 */}
                    <div className="artist-picture has-credit">
                        <img src={artist.pictureUrl} alt="" className="artist-cover-desktop" />
                        {credit}
                    </div>
                    <div className="artist-info-desktop">
                        <div className="artist-title-row">
                            <div>
                                {nameRow}
                                <span className="artist-subtitle">Artista</span>
                            </div>
                            {scoreBlock}
                        </div>
                        <div className="artist-stats-row">
                            {stats}
                            {actions}
                        </div>
                    </div>
                </div>
                <div className="artist-sections">
                    {sections.map((section) => (
                        <section key={section.key} className="artist-section" aria-labelledby={`artist-${section.key}-desktop`}>
                            <h2 id={`artist-${section.key}-desktop`} className="section-title">{section.title}</h2>
                            {section.cards.length > 0 ? (
                                <ul className="cards-grid">
                                    {section.cards.map((card) => (
                                        <li key={card.key}>{card.node}</li>
                                    ))}
                                </ul>
                            ) : (
                                <p className="section-empty">{section.empty}</p>
                            )}
                        </section>
                    ))}
                </div>
            </div>

            {/* Móvil */}
            <div className="mobile-artist-view">
                <div className="mobile-artist-hero has-credit">
                    <img src={artist.pictureUrl} alt="" className="mobile-hero-bg" />
                    {credit}
                </div>
                <div className="mobile-artist-content">
                    <div className="mobile-artist-title">
                        {nameRow}
                        <span className="artist-subtitle">Artista</span>
                    </div>
                    {stats}
                    <div className="mobile-score-action">
                        {scoreBlock}
                        {actions}
                    </div>
                    {/* Listados en carrusel */}
                    <div className="artist-sections-mobile">
                        {sections.map((section) => (
                            <section key={section.key} className="artist-section" aria-labelledby={`artist-${section.key}-mobile`}>
                                <h2 id={`artist-${section.key}-mobile`} className="section-title artist-section-title">{section.title}</h2>
                                {section.cards.length > 0 ? (
                                    <Carousel>
                                        {section.cards.map((card) => (
                                            <Fragment key={card.key}>{card.node}</Fragment>
                                        ))}
                                    </Carousel>
                                ) : (
                                    <p className="section-empty">{section.empty}</p>
                                )}
                            </section>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
}
