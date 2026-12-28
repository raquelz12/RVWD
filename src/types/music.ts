// Contrato entre el front y el backend.
// - Los ids son texto en todo (Better Auth usa ids de texto).
// - Los valores van en minúscula y sin tilde; el texto que se enseña lo pone cada pantalla.
// - Fechas en ISO (AAAA-MM-DD o AAAA-MM-DDTHH:mm:ssZ).
// - Cuando un elemento aparece dentro de otro se usa su versión "Summary", para no anidar sin fin.

import type { FollowState } from '@/app/lib/users';
import type { PictureCredit } from '@/db/schema/catalog';

/** Lo que se puede reseñar */
export type MediaType = 'artista' | 'album' | 'cancion';
/** Lo que se puede marcar como favorito */
export type FavType = MediaType | 'rvw' | 'comentario';

// ---------- Resúmenes ----------

export interface ArtistSummary {
    id: string;
    name: string;
    pictureUrl: string;
}

export interface AlbumSummary {
    id: string;
    type: 'album' | 'ep' | 'single';
    name: string;
    coverUrl: string;
    releaseDate: string | null;
    /** Nota media; null si no tiene RVWs */
    score: number | null;
    /** El principal */
    artist: ArtistSummary;
    /** Los nombres de todos sus artistas */
    artistNames: string;
}

export interface SongSummary {
    id: string;
    name: string;
    coverUrl: string;
    score: number | null;
    /** El principal */
    artist: ArtistSummary;
    /** Los nombres de todos sus artistas */
    artistNames: string;
}

/** Lo que un artista hace con otro que es el principal */
export interface Collaboration {
    id: string;
    type: 'cancion' | AlbumSummary['type'];
    name: string;
    coverUrl: string;
    score: number | null;
    artistNames: string;
}

/** Una canción en la lista de su disco */
export interface AlbumTrack extends SongSummary {
    durationMs: number | null;
}

export interface UserSummary {
    id: string;
    /** Sin la @ delante: la pone la pantalla */
    username: string;
    pictureUrl: string;
}

/** Una canción, un disco o un artista para elegirlo en una lista o un buscador */
export interface MusicPick {
    id: string;
    title: string;
    /** El artista o, si es un artista, "Artista" */
    subtitle: string;
    imageUrl: string;
}

// ---------- Catálogo musical ----------

export interface Artist {
    id: string;
    name: string;
    pictureUrl: string;
    /** Autor y licencia de la foto; null si no es de Wikimedia */
    pictureCredit: PictureCredit | null;
    score: number | null;
    stats: {
        followers: number;
        favs: number;
        rvws: number;
    };
    /** Álbumes y EPs */
    albums: AlbumSummary[];
    singles: AlbumSummary[];
    songs: SongSummary[];
    collaborations: Collaboration[];
    /** De quien lo está viendo */
    viewer: { isFaved: boolean; isFollowed: boolean; notify: boolean };
    /** Las RVWs destacadas, no todas */
    topRvws: ReviewSummary[];
}

export interface Album {
    id: string;
    name: string;
    coverUrl: string;
    releaseDate: string | null;
    score: number | null;
    stats: {
        minutes: number;
        favs: number;
        rvws: number;
    };
    /** El principal */
    artist: ArtistSummary;
    artistNames: string;
    /** Los otros artistas que tienen página */
    guests: { id: string; name: string }[];
    songs: AlbumTrack[];
    /** No se han podido traer las canciones: se volverá a intentar en la próxima visita */
    songsUnavailable: boolean;
    viewer: { isFaved: boolean };
    topRvws: ReviewSummary[];
}

export interface Song {
    id: string;
    name: string;
    coverUrl: string;
    releaseDate: string | null;
    score: number | null;
    stats: {
        minutes: number;
        favs: number;
        rvws: number;
    };
    /** El principal */
    artist: ArtistSummary;
    artistNames: string;
    /** Los otros artistas que tienen página */
    guests: { id: string; name: string }[];
    album: AlbumSummary | null;
    viewer: { isFaved: boolean };
    topRvws: ReviewSummary[];
}

// ---------- RVWs y comentarios ----------

/** Lo reseñado, con lo necesario para enseñarlo junto a la RVW */
export interface ReviewTarget {
    type: MediaType;
    id: string;
    name: string;
    imageUrl: string;
    /** null cuando lo reseñado es el propio artista */
    artist: ArtistSummary | null;
    /** Los nombres de todos sus artistas; null cuando lo reseñado es el propio artista */
    artistNames: string | null;
    /** Nota media de la comunidad */
    score: number | null;
}

export interface ReviewAuthor extends UserSummary {
    isPrivate: boolean;
    /** Si le sigue quien está viendo la RVW */
    follow: FollowState;
}

export interface Review {
    id: string;
    /** null = usuario eliminado */
    author: ReviewAuthor | null;
    /** Está entre los favoritos de quien la está viendo */
    isFaved: boolean;
    /** Es de quien la está viendo */
    isOwn: boolean;
    target: ReviewTarget;
    score: number;
    title: string;
    text: string;
    /** El día que se publicó, en hora de España (AAAA-MM-DD) */
    day: string;
    createdAt: string;
    editedAt: string | null;
    stats: {
        comments: number;
        favs: number;
    };
}

/** Para tarjetas y listas: un trozo del texto en vez del texto entero */
export type ReviewSummary = Omit<Review, 'text'> & { excerpt: string };

/** Los comentarios no van dentro de la RVW: se cargan aparte y por tandas */
export interface ReviewComment {
    id: string;
    /** null = usuario eliminado */
    author: UserSummary | null;
    /** Es de quien lo está viendo */
    isOwn: boolean;
    isFaved: boolean;
    /** Eliminado, pero con respuestas: llega sin autor ni texto */
    isDeleted: boolean;
    text: string;
    createdAt: string;
    edited: boolean;
    favs: number;
    /** Un solo nivel: las respuestas no tienen respuestas */
    replies: ReviewComment[];
}

// ---------- Usuarios ----------

/** Lo que ve cualquiera en /user/[username]. Nunca lleva email ni contraseña */
export interface PublicProfile {
    id: string;
    /** Sin la @ delante: la pone la pantalla */
    username: string;
    name: string;
    lastName: string | null;
    pictureUrl: string;
    bio: string;
    privacy: 'publica' | 'privada';
    /** desactivada: la ha cerrado su dueño o un admin la ha suspendido o baneado */
    status: 'activa' | 'desactivada';
    stats: {
        rvws: number;
        followers: number;
        following: number;
    };
    /** Siempre 4 huecos; null = hueco vacío */
    topSongs: (SongSummary | null)[];
}

export type NotificationKey = 'comments' | 'favs' | 'follows';
export type NotificationChannels = { bell: boolean; email: boolean };

/** El usuario de la sesión: lo público más sus datos privados.
 *  Los bloqueados y a quién sigue se consultan aparte */
export interface CurrentUser extends PublicProfile {
    email: string;
    emailVerified: boolean;
    role: 'usuario' | 'admin';
    showFullName: boolean;
    notificationPrefs: Record<NotificationKey, NotificationChannels>;
    createdAt: string;
}
