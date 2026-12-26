// De una RVW a lo que enseñan las tarjetas
import type { MediaType, Review } from '@/types/music';
import type { EditableReview } from './reviewRules';
import { userHref, type FollowTarget } from './users';

export const DELETED_USER = 'Usuario eliminado';

/** En la ficha de una música */
export const NO_RVWS = 'Todavía no tiene RVWs. ¡Escribe la primera!';
export const PRIVATE_RVWS = 'Sus RVWs son de cuentas privadas.';

export const MEDIA_LABEL = { album: 'Álbum', cancion: 'Canción', artista: 'Artista' } as const;
const MEDIA_PATH: Record<MediaType, string> = { album: 'album', cancion: 'song', artista: 'artist' };

export const mediaHref = (type: MediaType, id: string) => `/${MEDIA_PATH[type]}/${id}`;

/** Con la @ delante, o "Usuario eliminado" */
export const authorName = (author: Review['author']) => (author ? `@${author.username}` : DELETED_USER);

/** Su perfil; el tuyo es /profile y el de una cuenta eliminada no existe */
export const authorHref = (review: Pick<Review, 'author' | 'isOwn'>) =>
    review.isOwn ? '/profile' : review.author ? userHref(`@${review.author.username}`) : undefined;

/** Para seguir a su autor; null si es tuya o de una cuenta eliminada */
export const authorTarget = ({ author, isOwn }: Review): FollowTarget | null =>
    author && !isOwn ? { id: author.id, username: `@${author.username}`, isPrivate: author.isPrivate, follow: author.follow } : null;

/** Lo que enseña una ReviewBigCard */
export interface ReviewCardData {
    id: string;
    /** Con la @ delante, o "Usuario eliminado" */
    author: string;
    type: (typeof MEDIA_LABEL)[MediaType];
    title: string;
    artist: string;
    mediaHref: string;
    score: number;
    pageScore?: number;
    titleReview: string;
    reviewText: string;
    /** AAAA-MM-DD */
    reviewDate: string;
    commentsCount: number;
    favoritesCount: number;
    isFaved: boolean;
    artistHref?: string;
    imageUrl?: string;
    edited?: boolean;
    /** Si es tuya, lo que necesita el formulario para editarla */
    editable?: EditableReview;
}

export function toReviewCard(review: Review): ReviewCardData {
    const { target } = review;
    return {
        id: review.id,
        author: authorName(review.author),
        type: MEDIA_LABEL[target.type],
        title: target.name,
        artist: target.artist?.name ?? '',
        mediaHref: mediaHref(target.type, target.id),
        artistHref: target.artist ? mediaHref('artista', target.artist.id) : undefined,
        imageUrl: target.imageUrl,
        score: review.score,
        pageScore: target.score ?? undefined,
        titleReview: review.title,
        reviewText: review.text,
        reviewDate: review.day,
        edited: review.editedAt !== null,
        commentsCount: review.stats.comments,
        favoritesCount: review.stats.favs,
        isFaved: review.isFaved,
        editable: review.isOwn ? toEditable(review) : undefined,
    };
}

export const toEditable = (review: Review): EditableReview => ({
    reviewId: review.id,
    version: review.editedAt ?? review.createdAt,
    score: String(review.score),
    title: review.title,
    text: review.text,
    target: {
        type: review.target.type,
        id: review.target.id,
        title: review.target.name,
        subtitle: review.target.artist?.name ?? 'Artista',
        imageUrl: review.target.imageUrl,
    },
});
