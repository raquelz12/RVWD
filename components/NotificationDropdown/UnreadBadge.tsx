import Dot from '../Dot/Dot';
import './UnreadBadge.css';

/** El punto rojo de la campana: hay avisos sin leer. El número lo dice el aria-label del botón */
export default function UnreadBadge({ unread }: { unread: number }) {
    return unread > 0 ? <span className="bell-unread" aria-hidden="true"><Dot type="filled" /></span> : null;
}

export const bellLabel = (unread: number) => (unread > 0 ? `Notificaciones (${unread} sin leer)` : 'Notificaciones');
