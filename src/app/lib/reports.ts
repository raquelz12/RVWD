// Denuncias que hacen los usuarios (RVWs, comentarios y perfiles).
// Los valores son los mismos que en la base de datos; el label es el texto para el usuario.

export type ReportTargetType = 'rvw' | 'comentario' | 'perfil';

export type ReportReason = 'spam' | 'lenguaje_inapropiado' | 'acoso' | 'mal_uso';

export const REPORT_REASONS: { value: ReportReason; label: string }[] = [
    { value: 'spam', label: 'Spam o publicidad' },
    { value: 'lenguaje_inapropiado', label: 'Lenguaje inapropiado' },
    { value: 'acoso', label: 'Acoso o falta de respeto' },
    { value: 'mal_uso', label: 'Otro mal uso' },
];

/** Lo que se denuncia: tipo, id y autor (para enseñarlo en el modal) */
export interface ReportTarget {
    type: ReportTargetType;
    id: string;
    author: string;
}

export const REPORT_DETAILS_MAX = 500;
