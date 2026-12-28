'use client';

import { Fragment } from 'react';
import Link from 'next/link';
import ArtistNames from '../../../../components/ArtistNames/ArtistNames';
import Button from '../../../../components/Button/Button';
import Score from '../../../../components/Score/Score';
import './song.css';
import Carousel from '../../../../components/Carousel/Carousel';
import ReviewMediaCard from '../../../../components/ReviewMediaCard/ReviewMediaCard';
import ProfileStats from '../../../../components/ProfileStats/ProfileStats';
import Breadcrumbs from '../../../../components/Breadcrumbs/Breadcrumbs';
import { generateBreadcrumbs } from '@/utils/breadcrumbs';
import type { Song } from '@/types/music';
import FavButton from '../../../../components/FavButton/FavButton';
import Rvw from '../../../../components/Rvw/Rvw';
import { useModal } from '@/context/ModalContext';
import { useCurrentUser } from '@/lib/useCurrentUser';
import { NO_RVWS, PRIVATE_RVWS } from '@/app/lib/reviewCard';

export default function SongView({ song }: { song: Song }) {
    const { openAdd } = useModal();
    // Los admin no publican RVWs
    const { isAdmin } = useCurrentUser();

    const breadcrumbs = generateBreadcrumbs('song', song);

    const hasRvws = song.topRvws.length > 0;
    const noRvws = <p className="section-empty">{song.stats.rvws > 0 ? PRIVATE_RVWS : NO_RVWS}</p>;

    const nameRow = (
        <div className="media-name-row">
            <h1 className="page-title media-title">{song.name}</h1>
            <div className="media-title-actions">
                <FavButton target={{ type: 'cancion', id: song.id }} initialFaved={song.viewer.isFaved} itemLabel={song.name} className="title-fav-btn" />
            </div>
        </div>
    );

    const artistLink = (
        <ArtistNames names={song.artistNames} artists={[song.artist, ...song.guests]} linkClassName="song-artist" className="song-artists" />
    );

    const scoreBlock = (
        <div className="score-block">
            <span className="score-label"><Rvw>RVWD</Rvw> score</span>
            <Score score={song.score ?? '–'} variant="white" input={false} />
        </div>
    );

    const stats = (
        <ProfileStats
            minutes={song.stats.minutes}
            favs={song.stats.favs}
            rvws={song.stats.rvws}
        />
    );

    const rvwButton = !isAdmin && (
        <Button variant="primary" className="rvw-action-btn" onClick={() => openAdd({ type: 'cancion', id: song.id, title: song.name, subtitle: song.artistNames, imageUrl: song.coverUrl })}>
            <Rvw>RVW</Rvw>
        </Button>
    );

    return (
        <div className="song-page-container">
            <Breadcrumbs items={breadcrumbs} />

            {/* Escritorio y tablet */}
            <div className="desktop-song-view">
                <div className="song-header-desktop">
                    {/* Decorativa: el nombre ya va en el h1 */}
                    <img src={song.coverUrl} alt="" className="song-cover-desktop" />
                    <div className="song-info-desktop">
                        <div className="song-title-row">
                            <div>
                                {nameRow}
                                {artistLink}
                            </div>
                            {scoreBlock}
                        </div>
                        <div className="song-stats-row">
                            {stats}
                            {rvwButton}
                        </div>
                    </div>
                </div>
                <div className="song-sections">
                    <section className="song-section" aria-labelledby="song-rvws-desktop">
                        <h2 id="song-rvws-desktop" className="section-title">Top <Rvw>RVWS</Rvw></h2>
                        {hasRvws ? (
                            <ul className="cards-grid">
                                {song.topRvws.map((review) => (
                                    <li key={review.id}><ReviewMediaCard review={review} /></li>
                                ))}
                            </ul>
                        ) : noRvws}
                    </section>
                </div>
            </div>

            {/* Móvil */}
            <div className="mobile-song-view">
                <div className="mobile-song-hero">
                    <img src={song.coverUrl} alt="" className="mobile-hero-bg" />
                </div>
                <div className="mobile-song-content">
                    <div className="mobile-song-title">
                        {nameRow}
                        {artistLink}
                    </div>
                    {stats}
                    <div className="mobile-score-action">
                        {scoreBlock}
                        {rvwButton}
                    </div>
                    {/* Listado en carrusel */}
                    <div className="song-sections-mobile">
                        <section className="song-section" aria-labelledby="song-rvws-mobile">
                            <h2 id="song-rvws-mobile" className="section-title song-section-title">Top <Rvw>RVWS</Rvw></h2>
                            {hasRvws ? (
                                <Carousel>
                                    {song.topRvws.map((review) => (
                                        <Fragment key={review.id}><ReviewMediaCard review={review} /></Fragment>
                                    ))}
                                </Carousel>
                            ) : noRvws}
                        </section>
                    </div>
                </div>
            </div>
        </div>
    );
}
