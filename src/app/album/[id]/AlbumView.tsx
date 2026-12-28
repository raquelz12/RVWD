'use client';

import { Fragment, ReactNode } from 'react';
import Link from 'next/link';
import ArtistNames from '../../../../components/ArtistNames/ArtistNames';
import Button from '../../../../components/Button/Button';
import Score from '../../../../components/Score/Score';
import './album.css';
import MediaCard from '../../../../components/MediaCard/MediaCard';
import ReviewMediaCard from '../../../../components/ReviewMediaCard/ReviewMediaCard';
import Carousel from '../../../../components/Carousel/Carousel';
import ProfileStats from '../../../../components/ProfileStats/ProfileStats';
import Breadcrumbs from '../../../../components/Breadcrumbs/Breadcrumbs';
import { generateBreadcrumbs } from '@/utils/breadcrumbs';
import type { Album } from '@/types/music';
import FavButton from '../../../../components/FavButton/FavButton';
import TrackList from '../../../../components/TrackList/TrackList';
import Rvw from '../../../../components/Rvw/Rvw';
import { useModal } from '@/context/ModalContext';
import { useCurrentUser } from '@/lib/useCurrentUser';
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

export default function AlbumView({ album }: { album: Album }) {
    const { openAdd } = useModal();
    // Los admin no publican RVWs
    const { isAdmin } = useCurrentUser();

    const breadcrumbs = generateBreadcrumbs('album', album);

    // Las 4 mejor puntuadas (el Carousel solo tiene 4 letras: Я V W D); sin notas, en el orden del disco
    const topSongs = [...album.songs].sort((a, b) => (b.score ?? -1) - (a.score ?? -1)).slice(0, 4);

    // Si caben todas en las tarjetas, la lista solo las repetiría
    const hasMoreSongs = album.songs.length > topSongs.length;

    const sections: CardSection[] = [
        {
            key: 'rvws',
            title: <>Top <Rvw>RVWS</Rvw></>,
            cards: album.topRvws.map((review) => ({
                key: review.id,
                node: <ReviewMediaCard review={review} />,
            })),
            empty: album.stats.rvws > 0 ? PRIVATE_RVWS : NO_RVWS,
        },
        {
            key: 'songs',
            title: topTitle(album.songs, 'Top canciones', 'Canciones'),
            empty: album.songsUnavailable
                ? 'Ahora mismo no podemos traer las canciones. Vuelve a cargar la página en un momento.'
                : 'Todavía no tenemos la lista de canciones de este disco.',
            cards: topSongs.map((song) => ({
                key: song.id,
                node: (
                    <MediaCard
                        href={`/song/${song.id}`}
                        type="cancion"
                        title={song.name}
                        artist={song.artistNames}
                        imageUrl={album.coverUrl}
                        score={song.score ?? undefined}
                        forceShowInfo={true}
                        scoreType="white"
                    />
                ),
            })),
        },
    ].filter((section) => section.cards.length > 0 || section.empty);

    const nameRow = (
        <div className="media-name-row">
            <h1 className="page-title media-title">{album.name}</h1>
            <div className="media-title-actions">
                <FavButton target={{ type: 'album', id: album.id }} initialFaved={album.viewer.isFaved} itemLabel={album.name} className="title-fav-btn" />
            </div>
        </div>
    );

    const artistLink = (
        <ArtistNames names={album.artistNames} artists={[album.artist, ...album.guests]} linkClassName="album-artist" className="album-artists" />
    );

    const scoreBlock = (
        <div className="score-block">
            <span className="score-label"><Rvw>RVWD</Rvw> score</span>
            <Score score={album.score ?? '–'} variant="white" input={false} />
        </div>
    );

    const stats = (
        <ProfileStats
            minutes={album.stats.minutes}
            songs={album.songs.length}
            favs={album.stats.favs}
            rvws={album.stats.rvws}
        />
    );

    const rvwButton = !isAdmin && (
        <Button variant="primary" className="rvw-action-btn" onClick={() => openAdd({ type: 'album', id: album.id, title: album.name, subtitle: album.artistNames, imageUrl: album.coverUrl })}>
            <Rvw>RVW</Rvw>
        </Button>
    );

    return (
        <div className="album-page-container">
            <Breadcrumbs items={breadcrumbs} />

            {/* Escritorio y tablet */}
            <div className="desktop-album-view">
                <div className="album-header-desktop">
                    {/* Decorativa: el nombre ya va en el h1 */}
                    <img src={album.coverUrl} alt="" className="album-cover-desktop" />
                    <div className="album-info-desktop">
                        <div className="album-title-row">
                            <div>
                                {nameRow}
                                {artistLink}
                            </div>
                            {scoreBlock}
                        </div>
                        <div className="album-stats-row">
                            {stats}
                            {rvwButton}
                        </div>
                    </div>
                </div>
                <div className="album-sections">
                    {sections.map((section) => (
                        <section key={section.key} className="album-section" aria-labelledby={`album-${section.key}-desktop`}>
                            <h2 id={`album-${section.key}-desktop`} className="section-title">{section.title}</h2>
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
                    {hasMoreSongs && (
                        <section className="album-section" aria-labelledby="album-tracks-desktop">
                            <h2 id="album-tracks-desktop" className="section-title">Lista de canciones</h2>
                            <TrackList songs={album.songs} albumArtistId={album.artist.id} />
                        </section>
                    )}
                </div>
            </div>

            {/* Móvil */}
            <div className="mobile-album-view">
                <div className="mobile-album-hero">
                    <img src={album.coverUrl} alt="" className="mobile-hero-bg" />
                </div>
                <div className="mobile-album-content">
                    <div className="mobile-album-title">
                        {nameRow}
                        {artistLink}
                    </div>
                    {stats}
                    <div className="mobile-score-action">
                        {scoreBlock}
                        {rvwButton}
                    </div>
                    {/* Listados en carrusel */}
                    <div className="album-sections-mobile">
                        {sections.map((section) => (
                            <section key={section.key} className="album-section" aria-labelledby={`album-${section.key}-mobile`}>
                                <h2 id={`album-${section.key}-mobile`} className="section-title album-section-title">{section.title}</h2>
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
                        {hasMoreSongs && (
                            <section className="album-section" aria-labelledby="album-tracks-mobile">
                                <h2 id="album-tracks-mobile" className="section-title album-section-title">Lista de canciones</h2>
                                <TrackList songs={album.songs} albumArtistId={album.artist.id} />
                            </section>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
