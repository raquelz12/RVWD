// Lo que comparten las páginas de admin sobre moderación: estados, motivos, sanciones y lo que se enseña de cada cosa.
// Los datos salen de src/lib/admin; los valores son los mismos que en la base de datos.
import type { ReportReason, ReportTargetType } from './reports';

interface Status {
    label: string;
    className: string;
}

/** cerrado: su dueño la ha eliminado y está en los 30 días para recuperarla */
export type UserStatus = 'activo' | 'suspendido' | 'baneado' | 'cerrado';
export const USER_STATUS: Record<UserStatus, Status> = {
    activo: { label: 'Activo', className: 'status-activo' },
    suspendido: { label: 'Suspendido', className: 'status-suspendido' },
    baneado: { label: 'Baneado', className: 'status-baneado' },
    cerrado: { label: 'Cerrado', className: 'status-cerrado' },
};

export type UserRole = 'usuario' | 'admin';
export const ROLE_LABEL: Record<UserRole, string> = { usuario: 'Usuario', admin: 'Admin' };

export type ReportStatus = 'en_revision' | 'aplicada' | 'descartada';
export const REPORT_STATUS: Record<ReportStatus, Status> = {
    en_revision: { label: 'En revisión', className: 'status-en-revision' },
    aplicada: { label: 'Aplicada', className: 'status-aplicada' },
    descartada: { label: 'Descartada', className: 'status-descartada' },
};

export const REASON_LABEL: Record<ReportReason, string> = {
    spam: 'Spam',
    lenguaje_inapropiado: 'Palabras inapropiadas',
    acoso: 'Acoso',
    mal_uso: 'Mal uso',
};

export const TARGET_LABEL: Record<ReportTargetType, string> = { rvw: 'RVW', comentario: 'Comentario', perfil: 'Perfil' };

export type ContentType = 'rvw' | 'comentario';
export type ContentStatus = 'publicada' | 'oculta' | 'eliminada';
export const CONTENT_STATUS: Record<ContentStatus, Status> = {
    publicada: { label: 'Publicado', className: 'status-published' },
    oculta: { label: 'Oculto', className: 'status-hidden' },
    eliminada: { label: 'Eliminado', className: 'status-deleted' },
};

/** Una persona en las listas y fichas del panel */
export interface AdminPerson {
    id: string;
    name: string;
    /** Con la @ delante */
    username: string;
    avatar: string;
    status: UserStatus;
    role: UserRole;
    /** AAAA-MM-DD */
    suspendedUntil: string | null;
    /** Sanciones activas */
    sanctions: number;
}

export interface UserSanction {
    id: string;
    daysAgo: number;
    expiresIn: number;
    reason: string;
    type: string;
    internalNote: string;
    /** La RVW o el comentario por el que se puso, si sigue existiendo */
    contentId: string | null;
}

export interface ModerationEntry {
    id: string;
    daysAgo: number;
    /** "Tú", el @usuario del admin o "Admin" si ya no tiene cuenta */
    admin: string;
    action: string;
    note: string | null;
}

export const SANCTION_REASONS = [
    { value: 'Spam', label: 'Spam' },
    { value: 'Lenguaje inapropiado', label: 'Lenguaje inapropiado' },
    { value: 'Acoso', label: 'Acoso o falta de respeto' },
    { value: 'Plagio', label: 'Plagio de contenido' },
    { value: 'Contenido inapropiado', label: 'Contenido inapropiado' },
];

export const sanctionReasonLabel = (value: string) => SANCTION_REASONS.find((r) => r.value === value)?.label ?? value;

// Motivo de denuncia -> motivo de sanción equivalente (para precargar el modal)
export const REPORT_TO_SANCTION_REASON: Record<ReportReason, string> = {
    spam: 'Spam',
    lenguaje_inapropiado: 'Lenguaje inapropiado',
    acoso: 'Acoso',
    mal_uso: 'Contenido inapropiado',
};

// Al llegar a este número de sanciones activas se banea la cuenta
export const MAX_SANCTIONS = 3;

export const BAN_REASONS = [
    { value: '3 strikes', label: '3 strikes' },
    { value: 'Discurso de odio', label: 'Discurso de odio' },
    { value: 'Amenazas / Estafa', label: 'Amenazas o estafa' },
    { value: 'Bots / Review bombing', label: 'Bots / Review bombing' },
];

export const SUSPEND_DURATIONS = [
    { value: '3', label: '3 días' },
    { value: '7', label: '7 días' },
    { value: '15', label: '15 días' },
    { value: '30', label: '30 días' },
];

// Días que tarda en caducar una sanción (Ajustes de admin > Reglas de moderación)
export const SANCTION_EXPIRY_DAYS = 90;

// Días de suspensión automática con la penúltima sanción
export const AUTO_SUSPEND_DAYS = 7;

export const NOTE_MAX = 1000;

export type SanctionType = 'aviso' | 'suspension' | 'baneo';
export const SANCTION_TYPE_LABEL: Record<SanctionType, string> = {
    aviso: 'Aviso al usuario',
    suspension: `Suspensión temporal (${AUTO_SUSPEND_DAYS} días)`,
    baneo: `Baneo (${MAX_SANCTIONS} sanciones)`,
};

/** Qué supone añadir una sanción a quien ya tiene `count` activas:
 *  la penúltima suspende la cuenta unos días y la última la banea */
export const nextSanction = (count: number): SanctionType =>
    count + 1 >= MAX_SANCTIONS ? 'baneo' : count + 1 === MAX_SANCTIONS - 1 ? 'suspension' : 'aviso';

/** Texto del modal de añadir sanción: avisa de lo que pasará con la cuenta */
export const sanctionHint = (count: number, firstName: string) => {
    const type = nextSanction(count);
    if (type === 'baneo') return `Con esta se baneará la cuenta de ${firstName}.`;
    if (type === 'suspension') return `Con esta se suspenderá la cuenta ${AUTO_SUSPEND_DAYS} días.`;
    return 'Selecciona el motivo y añade una nota interna.';
};
