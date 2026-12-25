import { authorName } from '@/app/lib/reviewCard';
import type { ReviewSummary } from '@/types/music';
import MediaCard from '../MediaCard/MediaCard';

/** Una RVW en la ficha de lo reseñado: la portada con quién la ha escrito y su nota */
export default function ReviewMediaCard({ review }: { review: ReviewSummary }) {
    const { target } = review;
    return (
        <MediaCard
            href={`/reviews/${review.id}`}
            type={target.type}
            title={target.name}
            artist={target.artist?.name ?? target.name}
            imageUrl={target.imageUrl}
            userName={authorName(review.author)}
            userPicture={review.author?.pictureUrl ?? '/default-avatar.svg'}
            score={review.score}
            forceShowInfo
        />
    );
}
