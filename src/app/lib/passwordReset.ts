/* Recuperar contraseña: validaciones comunes y resultado del enlace del correo */

/** Mínimo de caracteres de una contraseña (el mismo que en Admin > Ajustes) */
export const PASSWORD_MIN_LENGTH = 8;

/** Lo que dura el enlace del correo (se dice en los textos) */
export const RESET_LINK_DURATION = '1 hora';

export const isValidEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

/** Error de la contraseña nueva, o '' si está bien */
export function newPasswordError(password: string, repeat: string): string {
    if (password.length < PASSWORD_MIN_LENGTH) return `La contraseña debe tener al menos ${PASSWORD_MIN_LENGTH} caracteres.`;
    if (password !== repeat) return 'Las contraseñas no coinciden.';
    return '';
}

type Param = string | string[] | undefined;

/**
 * Token del enlace, o null si ya no vale. Lo comprueba Better Auth (/api/auth/reset-password/...), que
 * redirige a /reset-password con ?token=... o, si ha caducado, se ha usado o no existe, con ?error=...
 */
export function getResetToken({ token, error }: { token?: Param; error?: Param }): string | null {
    if (error !== undefined || typeof token !== 'string') return null;
    return token.trim() || null;
}
