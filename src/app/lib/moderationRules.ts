// Las reglas de moderación que se cambian desde Admin > Ajustes. Se leen con src/lib/admin/teamSettings.ts
export interface ModerationRules {
    /** Días que se pueden elegir al suspender una cuenta */
    suspendDays: number[];
    /** Denuncias pendientes con las que un contenido se oculta solo; null, apagado */
    autoHideAt: number | null;
    /** Sin mayúsculas. Lo que contenga una aparece en Denuncias */
    words: string[];
}

export const DEFAULT_MODERATION_RULES: ModerationRules = {
    suspendDays: [3, 7, 15, 30],
    autoHideAt: null,
    words: ['compra seguidores', 'seguidores gratis', 'gana dinero'],
};

export const SUSPEND_DAYS_MAX = 365;
export const SUSPEND_OPTIONS_MAX = 10;
export const WORD_MAX = 60;
export const WORDS_MAX = 200;

export const daysLabel = (days: number) => `${days} ${days === 1 ? 'día' : 'días'}`;
