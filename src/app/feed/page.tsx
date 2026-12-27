import type { Metadata } from 'next';
import { after } from 'next/server';
import Link from 'next/link';
import './feed.css';
import ArtistCard from '../../../components/ArtistCard/ArtistCard';
import FeedEmpty from '../../../components/FeedEmpty/FeedEmpty';
import FeedTabs from '../../../components/FeedTabs/FeedTabs';
import FollowButton from '../../../components/FollowButton/FollowButton';
import NewReviewsButton from '../../../components/NewReviewsButton/NewReviewsButton';
import RequireSession from '../../../components/RequireSession/RequireSession';
import ReviewBigCard from '../../../components/ReviewBigCard/ReviewBigCard';
import ReviewMediaCard from '../../../components/ReviewMediaCard/ReviewMediaCard';
import Rvw from '../../../components/Rvw/Rvw';
import SideDrawer from '../../../components/SideDrawer/SideDrawer';
import SmallCard from '../../../components/SmallCard/SmallCard';
import { copyCovers } from '@/lib/catalog/coverCopies';
import {
    getFavoriteReviews, getFeedReviews, getNewReleases, getSimilarUsers, getSuggestedArtists, getSuggestedReviews,
    getWeekFavoriteReviews, getWeekTop,
} from '@/lib/feed';
import { getLatestNews } from '@/lib/news';
import { requireOnboarded } from '@/lib/session';
import type { Review, ReviewSummary } from '@/types/music';
import { formatDate } from '../lib/adminFilters';
import {
    FEED_FILTERS, REVIEWS_PER_BATCH, filterHref, parseBatches, parseFilter, type FeedFilter, type FeedSearchParams,
} from '../lib/feedPages';
import { authorHref, authorTarget, mediaHref, toReviewCard } from '../lib/reviewCard';
import { userHref } from '../lib/users';
import { NO_INDEX } from '@/lib/seo';

export const metadata: Metadata = { title: 'Feed', robots: NO_INDEX };

export const instant = false;

interface FeedProps {
    searchParams: FeedSearchParams;
}

export default function FeedPage(props: FeedProps) {
    return (
        <RequireSession path="/feed" onboarding="done">
            <Feed {...props} />
        </RequireSession>
    );
}

async function Feed({ searchParams }: FeedProps) {
    const me = await requireOnboarded('/feed');
    const { tab, ver, tipo } = await searchParams;
    const isDiscover = tab === 'descubrir';

    return (
        <div className="feed-container">
            <h1 className="sr-only">Feed</h1>
            <FeedTabs currentTab={isDiscover ? 'descubrir' : 'para-ti'} />
            {isDiscover
                ? <Discover userId={me.id} filter={parseFilter(tipo)} />
                : <ForYou userId={me.id} batches={parseBatches(ver)} />}
        </div>
    );
}

async function ForYou({ userId, batches }: { userId: string; batches: number }) {
    // Antes de consultar: lo que se publique mientras tanto cuenta como nuevo
    const loadedAt = new Date().toISOString();
    const shown = batches * REVIEWS_PER_BATCH;
    const [reviews, artists, favorites, releases] = await Promise.all([
        // Una más, para saber si quedan
        getFeedReviews(userId, shown + 1),
        getSuggestedArtists(userId),
        getFavoriteReviews(userId),
        getNewReleases(userId),
    ]);
    after(() => copyCovers(releases.map((album) => album.id)));
    const [first, ...rest] = reviews.slice(0, shown);

    return (
        <div className="feed">
            <div className="feed-main-column">
                <NewReviewsButton since={loadedAt} />
                {!first && artists.length === 0 && favorites.length === 0 && <FeedEmpty />}
                {first && <FeedReview review={first} />}
                {artists.length > 0 && (
                    <section className="feed-section">
                        <h2 className="section-title">Artistas que te podrían gustar</h2>
                        <div className="might-like-cards">
                            {artists.map((artist) => (
                                <ArtistCard
                                    key={artist.id}
                                    href={mediaHref('artista', artist.id)}
                                    name={artist.name}
                                    imageUrl={artist.pictureUrl}
                                    followId={artist.id}
                                    hasScore
                                    score={artist.score ?? undefined}
                                    variant="white"
                                />
                            ))}
                        </div>
                    </section>
                )}
                {favorites.length > 0 && <ReviewRow title={<><Rvw>RVWS</Rvw> favoritas para ti</>} reviews={favorites} />}
                {rest.map((review) => <FeedReview key={review.id} review={review} />)}
                {reviews.length > shown && (
                    <Link href={`/feed?ver=${batches + 1}`} scroll={false} className="custom-button outline feed-link-button">
                        Ver más
                    </Link>
                )}
            </div>
            {releases.length > 0 && (
                <SideDrawer title="Nuevos lanzamientos" icon="/fire-solid-full.svg">
                    {releases.map((album) => (
                        <Link key={album.id} href={mediaHref('album', album.id)}>
                            <SmallCard type={album.type} title={album.name} artist={album.artist.name} imageUrl={album.coverUrl} />
                        </Link>
                    ))}
                </SideDrawer>
            )}
        </div>
    );
}

async function Discover({ userId, filter }: { userId: string; filter: FeedFilter }) {
    const [top, favorites, users, reviews, news] = await Promise.all([
        getWeekTop(filter),
        getWeekFavoriteReviews(userId),
        getSimilarUsers(userId),
        getSuggestedReviews(userId),
        getLatestNews(),
    ]);
    // Con un filtro sin resultados el bloque se queda: si no, no se podría quitar el filtro
    const showTop = top.length > 0 || filter !== 'todo';

    return (
        <div className="feed">
            <div className="feed-main-column">
                {!showTop && favorites.length === 0 && users.length === 0 && reviews.length === 0 && <FeedEmpty />}
                {showTop && (
                    <section className="feed-section">
                        <nav className="buttons-container" aria-label="Filtrar el top de la semana">
                            {FEED_FILTERS.map(({ value, label }) => (
                                <Link
                                    key={value}
                                    href={filterHref(value)}
                                    scroll={false}
                                    className={`custom-button ${value === filter ? 'primary' : 'outline'} feed-link-button`}
                                    aria-current={value === filter ? 'true' : undefined}
                                >
                                    {label}
                                </Link>
                            ))}
                        </nav>
                        <h2 className="section-title">Top de la semana</h2>
                        {top.length > 0 ? (
                            <ol className="weekly-top-cards-list">
                                {top.map((item, index) => (
                                    <li key={`${item.type}-${item.id}`} className="weekly-top-card">
                                        <span className="weekly-top-card-number">{index + 1}</span>
                                        <Link href={mediaHref(item.type, item.id)} className="weekly-top-link">
                                            <SmallCard
                                                variant="large"
                                                type={item.card}
                                                title={item.title}
                                                artist={item.artist}
                                                imageUrl={item.imageUrl}
                                                score={item.score ?? undefined}
                                            />
                                        </Link>
                                    </li>
                                ))}
                            </ol>
                        ) : (
                            <p className="feed-empty-text">Esta semana no hay <Rvw>RVWS</Rvw> de este tipo.</p>
                        )}
                    </section>
                )}
                {favorites.length > 0 && <ReviewRow title={<><Rvw>RVWS</Rvw> favoritas de la semana</>} reviews={favorites} />}
                {users.length > 0 && (
                    <section className="feed-section">
                        <h2 className="section-title">Tienes mucho en común con...</h2>
                        <div className="users-cards">
                            {users.map((user) => (
                                <div key={user.id} className="user-card">
                                    <Link href={userHref(user.username)} className="user-card-link">
                                        <img src={user.avatarUrl} alt="" className="user-image" />
                                        <div className="user-info">
                                            <span className="username">{user.username}</span>
                                            {user.name && <span className="name">{user.name}</span>}
                                        </div>
                                    </Link>
                                    <FollowButton user={user} />
                                </div>
                            ))}
                        </div>
                    </section>
                )}
                {reviews.length > 0 && (
                    <section className="feed-section">
                        <h2 className="section-title"><Rvw>RVWS</Rvw> que podrían gustarte</h2>
                        {reviews.map((review) => <FeedReview key={review.id} review={review} />)}
                    </section>
                )}
            </div>
            {/* Se escriben en Admin > Ajustes */}
            {news.length > 0 && (
                <SideDrawer title="Novedades" icon="/newspaper-solid-full.svg">
                    {news.map((item) => (
                        <article key={item.id} className="discovery-card">
                            <h3 className="block-title">{item.title}</h3>
                            <p>{item.body}</p>
                            <time dateTime={item.date} className="discovery-date">{formatDate(item.date)}</time>
                            {item.fromSuggestion && <Link href="/suggestions" className="discovery-link">Ver sugerencias hechas</Link>}
                        </article>
                    ))}
                </SideDrawer>
            )}
        </div>
    );
}

/** Una RVW de otra persona, con su autor en la cabecera */
function FeedReview({ review }: { review: Review }) {
    const { id, author, editable: _editable, ...card } = toReviewCard(review);
    return (
        <ReviewBigCard
            {...card}
            href={`/reviews/${id}`}
            reviewId={id}
            username={author}
            userHref={authorHref(review)}
            userImageUrl={review.author?.pictureUrl ?? '/default-avatar.svg'}
            authorTarget={authorTarget(review)}
            authorDeleted={!review.author}
        />
    );
}

function ReviewRow({ title, reviews }: { title: React.ReactNode; reviews: ReviewSummary[] }) {
    return (
        <section className="feed-section">
            <h2 className="section-title">{title}</h2>
            <div className="media-cards-row">
                {reviews.map((review) => <ReviewMediaCard key={review.id} review={review} />)}
            </div>
        </section>
    );
}
