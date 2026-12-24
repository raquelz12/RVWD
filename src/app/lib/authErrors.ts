/* Errores de Better Auth en español. Los códigos vienen de la respuesta de /api/auth */

export interface AuthError {
    code?: string;
    status?: number;
}

const MESSAGES: Record<string, string> = {
    USERNAME_IS_ALREADY_TAKEN: 'Ese nombre de usuario ya está cogido. Prueba con otro.',
    PASSWORD_TOO_LONG: 'La contraseña es demasiado larga.',
    INVALID_EMAIL: 'Escribe un email válido.',
    PROVIDER_NOT_FOUND: 'Entrar con Google no está disponible ahora mismo.',
};

export function authErrorMessage(error: AuthError): string {
    if (error.status === 429) return 'Has hecho demasiados intentos. Espera un poco y vuelve a probar.';
    return (error.code && MESSAGES[error.code]) || 'Algo ha fallado. Vuelve a intentarlo en un momento.';
}
