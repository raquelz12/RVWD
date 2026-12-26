/* Errores de Better Auth en español. Los códigos vienen de la respuesta de /api/auth */

export interface AuthError {
    code?: string;
    status?: number;
    message?: string;
}

const MESSAGES: Record<string, string> = {
    USERNAME_IS_ALREADY_TAKEN: 'Ese nombre de usuario ya está cogido. Prueba con otro.',
    PASSWORD_TOO_LONG: 'La contraseña es demasiado larga.',
    // Al cambiarla en Ajustes (al entrar es BAD_CREDENTIALS)
    INVALID_PASSWORD: 'La contraseña actual no es correcta.',
    INVALID_EMAIL: 'Escribe un email válido.',
    REGISTRATION_CLOSED: 'El registro está cerrado: ahora mismo no se pueden crear cuentas nuevas.',
    PROVIDER_NOT_FOUND: 'Entrar con Google no está disponible ahora mismo.',
};

/** Entrar con datos que no valen. Un único mensaje para todos: así no se sabe si existe la cuenta */
const BAD_CREDENTIALS = new Set([
    'INVALID_USERNAME_OR_PASSWORD',
    'INVALID_EMAIL_OR_PASSWORD',
    'INVALID_USERNAME',
    'USERNAME_TOO_SHORT',
    'USERNAME_TOO_LONG',
    'INVALID_EMAIL',
    'PASSWORD_TOO_LONG',
]);

export const isBadCredentials = (error: AuthError) => !!error.code && BAD_CREDENTIALS.has(error.code);
export const BAD_CREDENTIALS_TEXT = 'El usuario o la contraseña no son correctos.';

export function authErrorMessage(error: AuthError): string {
    // Este texto ya viene en español y con la fecha: lo escribe el servidor (src/lib/auth.ts)
    if (error.code === 'BANNED_USER' && error.message) return error.message;
    if (error.status === 429) return 'Has hecho demasiados intentos. Espera un poco y vuelve a probar.';
    return (error.code && MESSAGES[error.code]) || 'Algo ha fallado. Vuelve a intentarlo en un momento.';
}
