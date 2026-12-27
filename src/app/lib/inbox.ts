// Los mensajes de /contact y /suggestions: listas y textos que comparten los formularios, la Bandeja y el servidor
import type { Option } from './adminLists';

export type InboxType = 'contacto' | 'sugerencia';
export type InboxStatus = 'recibido' | 'en_curso' | 'en_estudio' | 'en_desarrollo' | 'resuelto' | 'implementado' | 'descartado';

export const INBOX_NAME_MAX = 100;
export const INBOX_EMAIL_MAX = 254;
/** El mismo que en la base de datos (inbox_message_length) */
export const INBOX_MESSAGE_MAX = 2000;
export const INBOX_REPLY_MAX = 5000;
export const INBOX_NOTE_MAX = 1000;

export const TYPE_LABEL: Record<InboxType, string> = { contacto: 'Contacto', sugerencia: 'Sugerencia' };
export const isInboxType = (value: unknown): value is InboxType => value === 'contacto' || value === 'sugerencia';

/** El motivo (contacto) o la categoría (sugerencia) */
export const CATEGORIES: Record<InboxType, Option[]> = {
    contacto: [
        { value: 'duda', label: 'Duda' },
        { value: 'problema', label: 'Problema con mi cuenta' },
        { value: 'colaboracion', label: 'Colaboración' },
        { value: 'queja', label: 'Queja' },
        { value: 'otra', label: 'Otra' },
    ],
    sugerencia: [
        { value: 'mejora', label: 'Mejora' },
        { value: 'nueva_funcionalidad', label: 'Nueva funcionalidad' },
        { value: 'error', label: 'Error' },
        { value: 'otra', label: 'Otra' },
    ],
};
export const categoryLabel = (type: InboxType, value: string) => CATEGORIES[type].find((option) => option.value === value)?.label ?? value;

/** Los estados de cada tipo, en orden. En la base de datos lo limita inbox_status_by_type */
export const STATUSES: Record<InboxType, Option[]> = {
    contacto: [
        { value: 'recibido', label: 'Recibido' },
        { value: 'en_curso', label: 'En curso' },
        { value: 'resuelto', label: 'Resuelto' },
        { value: 'descartado', label: 'Descartado' },
    ],
    sugerencia: [
        { value: 'recibido', label: 'Recibida' },
        { value: 'en_estudio', label: 'En estudio' },
        { value: 'en_desarrollo', label: 'En desarrollo' },
        { value: 'implementado', label: 'Implementada' },
        { value: 'descartado', label: 'Descartada' },
    ],
};
export const statusLabel = (type: InboxType, status: InboxStatus) => STATUSES[type].find((option) => option.value === status)?.label ?? status;

/** Color del estado: nuevo, en marcha, terminado o descartado */
export const statusClass = (status: InboxStatus) =>
    status === 'recibido' ? 'is-new'
        : status === 'descartado' ? 'is-dismissed'
            : status === 'resuelto' || status === 'implementado' ? 'is-done'
                : 'is-progress';

/** Al responder, un mensaje nuevo pasa a "en marcha" */
export const statusAfterReply = (type: InboxType, status: InboxStatus): InboxStatus =>
    status !== 'recibido' ? status : type === 'contacto' ? 'en_curso' : 'en_estudio';

// ---------- Filtros del listado ----------

/** Lo que se ve sin elegir nada: lo que queda por atender */
export const OPEN = 'abiertos';

const BASE_STATUS_OPTIONS: Option[] = [
    { value: OPEN, label: 'Abiertos' },
    { value: 'todos', label: 'Todos' },
    { value: 'no_leidos', label: 'Solo no leídos' },
];

/** En "Todo" se mezclan tipos, así que se agrupan los estados finales */
export const statusFilter = (type: InboxType | null): Option[] =>
    type
        ? [...BASE_STATUS_OPTIONS, ...STATUSES[type]]
        : [...BASE_STATUS_OPTIONS, { value: 'terminados', label: 'Resueltos / Implementadas' }, { value: 'descartado', label: 'Descartados' }];

export const categoryFilter = (type: InboxType): Option[] => [{ value: 'all', label: 'Todos' }, ...CATEGORIES[type]];

// ---------- Respuestas ----------

export const greetingFor = (name: string | null) => (name ? `Hola ${name.split(' ')[0]},` : '¡Hola!');

export interface ReplyTemplate {
    id: string;
    type: InboxType;
    label: string;
    /** El saludo y la firma se añaden aparte */
    text: string;
}

/** Las plantillas y la firma, iguales para todos los admin. Se cambian en Admin > Ajustes (src/lib/admin/teamSettings.ts) */
export interface ReplySettings {
    signature: string;
    templates: ReplyTemplate[];
}

export const SIGNATURE_MAX = 200;
export const TEMPLATE_LABEL_MAX = 60;
export const TEMPLATE_TEXT_MAX = 2000;
export const TEMPLATES_MAX = 50;

const FIRST_TEMPLATES: Record<InboxType, { value: string; label: string; text: string }[]> = {
    contacto: [
        { value: 'thanks', label: 'Gracias por escribir', text: 'Gracias por escribirnos. Hemos recibido tu mensaje y lo estamos revisando; te respondemos lo antes posible.' },
        { value: 'more-info', label: 'Pedir más información', text: 'Para poder ayudarte necesitamos un poco más de información: ¿podrías indicarnos tu nombre de usuario y, si puedes, una captura del problema?' },
        { value: 'solved', label: 'Problema resuelto', text: 'Ya hemos solucionado el problema. Prueba de nuevo y, si sigue pasando, responde a este correo.' },
        { value: 'collab', label: 'Colaboración: lo estudiamos', text: 'Gracias por tu propuesta de colaboración. La estudiaremos con el equipo y te diremos algo en los próximos días.' },
    ],
    sugerencia: [
        { value: 'thanks', label: 'Gracias, la estudiaremos', text: 'Gracias por tu sugerencia. La hemos apuntado y la estudiaremos con el equipo.' },
        { value: 'in-progress', label: 'Ya está en desarrollo', text: 'Buenas noticias: tu sugerencia ya está en desarrollo.' },
        { value: 'done', label: 'Ya está disponible', text: 'Tu sugerencia ya está disponible en la web. ¡Gracias por la idea!' },
        { value: 'declined', label: 'No encaja por ahora', text: 'Gracias por tu sugerencia. Por ahora no encaja en lo que tenemos planeado, pero la tendremos en cuenta más adelante.' },
    ],
};

export const DEFAULT_REPLY_SETTINGS: ReplySettings = {
    signature: 'Un saludo,\nEl equipo de RVWD',
    templates: (Object.keys(FIRST_TEMPLATES) as InboxType[]).flatMap((type) =>
        FIRST_TEMPLATES[type].map(({ value, label, text }) => ({ id: `${type}-${value}`, type, label, text }))
    ),
};
