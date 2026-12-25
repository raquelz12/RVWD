// Lo que se enseña de los usuarios y sus enlaces. Los datos salen de src/lib/users.ts
import type { MusicPick } from '@/types/music';

/** Relación del usuario de la sesión con otro. solicitado: a la espera de que lo acepte (cuenta privada) */
export type FollowState = 'no' | 'solicitado' | 'siguiendo';

/** A quién se sigue o se deja de seguir */
export interface FollowTarget {
    id: string;
    /** Con la @ delante, como se enseña en toda la web */
    username: string;
    isPrivate: boolean;
    follow: FollowState;
}

/** Cada usuario en las listas de seguidores y seguidos */
export interface FollowListUser extends FollowTarget {
    /** null = ha elegido que solo se vea su @usuario */
    name: string | null;
    avatarUrl: string;
    /** Es el usuario de la sesión: sin botón de seguir */
    isSelf: boolean;
}

/** El perfil que ve otra persona */
export interface ProfileUser extends FollowListUser {
    /** false: la ha cerrado su dueño o un admin la ha suspendido o baneado. Solo se ve el @usuario */
    isActive: boolean;
    /** Se ve todo: es pública o es privada y ya le sigues. Si no, bio y topSongs llegan vacíos */
    canSee: boolean;
    bio: string;
    stats: { followers: number; following: number; rvws: number };
    topSongs: (MusicPick | null)[];
}

/** Una solicitud de seguimiento pendiente */
export interface FollowRequest {
    userId: string;
    username: string;
    avatarUrl: string;
    /** Fecha y hora ISO */
    date: string;
}

export const usernameSlug = (username: string) => username.replace(/^@/, '');

/** El trozo de la URL ya decodificado (con un % mal puesto se deja tal cual) */
export const slugFromParam = (raw: string) => {
    try {
        return decodeURIComponent(raw);
    } catch {
        return raw;
    }
};

/** Enlace al perfil de un usuario. El tuyo te lleva a /profile, que es donde se edita */
export const userHref = (username: string) => `/user/${encodeURIComponent(usernameSlug(username))}`;

/** Enlaces a las listas de seguidores y seguidos de un perfil */
export const followersHref = (username: string) => `${userHref(username)}/followers`;
export const followingHref = (username: string) => `${userHref(username)}/following`;
