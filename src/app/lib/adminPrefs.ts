// Los avisos del panel que elige cada admin en sus ajustes. Se mandan desde src/lib/admin/adminNotices.ts
import type { AdminPrefs } from '@/db/schema/auth';

export type { AdminPrefs };
export type AdminNoticeKind = 'reports' | 'contact' | 'suggestions';
export const ADMIN_NOTICE_KINDS: AdminNoticeKind[] = ['reports', 'contact', 'suggestions'];

/** Hasta que los cambia */
export const DEFAULT_ADMIN_PREFS: AdminPrefs = {
    reports: { bell: true, email: false },
    contact: { bell: true, email: true },
    suggestions: { bell: true, email: false },
    urgentAt: 5,
    digest: true,
};

/** Denuncias de un mismo contenido o perfil: para el aviso urgente y para ocultar automáticamente */
export const REPORT_THRESHOLDS = [3, 5, 10];
