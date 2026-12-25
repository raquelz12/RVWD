/* Confirmar email: el enlace del correo (al registrarse y al cambiar el email en Ajustes) */

/** Lo que dura el enlace del correo (se dice en los textos) */
export const VERIFY_LINK_DURATION = '24 horas';

/** confirmed: cuenta nueva; email-changed: email nuevo de Ajustes */
export type VerifyStatus = 'confirmed' | 'email-changed' | 'expired' | 'invalid';

/** A dónde manda Better Auth después de comprobar el enlace de una cuenta nueva */
export const VERIFY_CALLBACK_URL = '/verify-email?status=confirmed';

/** Lo mismo para el email nuevo de Ajustes */
export const EMAIL_CHANGED_CALLBACK_URL = '/verify-email?status=email-changed';

type Param = string | string[] | undefined;

/**
 * Resultado del enlace. El token lo comprueba Better Auth (/api/auth/verify-email), que después
 * redirige a /verify-email?status=... y, si algo falla, le añade &error=CÓDIGO.
 */
export function getVerifyStatus({ status, error }: { status?: Param; error?: Param }): VerifyStatus {
    if (error !== undefined) return error === 'TOKEN_EXPIRED' ? 'expired' : 'invalid';
    if (status === 'confirmed' || status === 'email-changed') return status;
    return 'invalid';
}
