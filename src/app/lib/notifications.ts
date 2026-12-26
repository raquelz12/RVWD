// Lo que se enseña de cada aviso. Los datos salen de src/lib/notifications.ts
export type NotificationKind =
    | 'comentario' | 'respuesta' | 'fav_review' | 'fav_comentario' | 'solicitud' | 'nuevo_seguidor' | 'nuevo_disco' | 'moderacion' | 'sugerencia';

export interface NotificationItem {
    id: string;
    kind: NotificationKind;
    /** El @usuario; si es un disco nuevo, el artista; si es de moderación o de una sugerencia, RVWD */
    from: string;
    avatarUrl: string;
    /** Portada o foto de lo reseñado, o del disco nuevo; null si va de seguidores */
    coverUrl: string | null;
    /** De qué música habla; vacío si va de seguidores */
    title: string;
    /** Solo en los discos nuevos */
    albumType: 'album' | 'ep' | 'single' | null;
    /** El texto entero, solo en los de moderación y sugerencias */
    message: string | null;
    href: string;
    /** Fecha y hora ISO */
    date: string;
    read: boolean;
}

/** Lo que necesita la campana */
export interface NotificationsResponse {
    items: NotificationItem[];
    unread: number;
}
