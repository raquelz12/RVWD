import Rvw from '../Rvw/Rvw';
import type { NotificationItem, NotificationKind } from '@/app/lib/notifications';

/** Las que hablan de una RVW */
const ABOUT_REVIEW: Partial<Record<NotificationKind, string>> = {
    comentario: 'Puso un comentario en tu',
    respuesta: 'Respondió a tu comentario en la',
    fav_review: 'Dio fav a tu',
    fav_comentario: 'Dio fav a tu comentario en la',
};

const NEW_ALBUM = { album: 'un disco nuevo', ep: 'un EP nuevo', single: 'un single nuevo' };

// Texto de una notificación: lo comparten la página /notifications y el desplegable de la campana
export default function NotificationText({ notif, className }: { notif: NotificationItem; className?: string }) {
    const { kind, title, albumType, message } = notif;
    if (kind === 'moderacion' || kind === 'sugerencia') return <p className={className}>{message}</p>;
    if (kind === 'solicitud') return <p className={className}>Ha solicitado seguirte</p>;
    if (kind === 'nuevo_seguidor') return <p className={className}>Ha empezado a seguirte</p>;
    if (kind === 'nuevo_disco') return <p className={className}>Ha sacado {NEW_ALBUM[albumType ?? 'album']}: <strong>{title}</strong></p>;
    return (
        <p className={className}>
            {ABOUT_REVIEW[kind]} <Rvw>RVW</Rvw> de <strong>{title}</strong>
        </p>
    );
}
