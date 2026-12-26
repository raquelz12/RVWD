// Ajustes de la web que se editan desde Admin > Ajustes: sus tipos y los valores de partida. Se leen con src/lib/siteSettings.ts

export const CONTACT_EMAIL = 'rvwdnotif@gmail.com';

export interface Maintenance {
    active: boolean;
    message: string;
    /** Hora aproximada de vuelta, "18:00"; vacía si no se sabe */
    returnTime: string;
}

export type NoticeTone = 'info' | 'warning';
export interface SiteNotice {
    text: string;
    tone: NoticeTone;
}

export interface SiteSettings {
    maintenance: Maintenance;
    registrationOpen: boolean;
    /** El mensaje que sale arriba en toda la web, o null */
    notice: SiteNotice | null;
}

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
    maintenance: { active: false, message: 'Estamos actualizando la página para que funcione mejor.', returnTime: '' },
    registrationOpen: true,
    notice: null,
};

export const MAINTENANCE_MESSAGE_MAX = 300;
export const NOTICE_MAX = 200;
