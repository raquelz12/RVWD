import { authErrorMessage } from '@/app/lib/authErrors';
import { EMAIL_CHANGED_CALLBACK_URL } from '@/app/lib/emailVerification';
import { isValidEmail } from '@/app/lib/passwordReset';
import { authClient, tryAuth } from './auth-client';
import type { ActionResult } from './tryAction';

/**
 * Pide cambiar el email (Ajustes de usuario y de admin): se manda un enlace al nuevo y no cambia hasta abrirlo.
 * Si el nuevo ya es de otra cuenta también sale bien, pero no llega nada: así no se sabe quién tiene cuenta.
 */
export async function requestEmailChange(newEmail: string, currentEmail: string): Promise<ActionResult> {
    if (!isValidEmail(newEmail)) return { error: 'Escribe un email válido.' };
    if (newEmail === currentEmail) return { error: 'Ese ya es tu email.' };
    const { error } = await tryAuth(authClient.changeEmail({ newEmail, callbackURL: EMAIL_CHANGED_CALLBACK_URL }));
    return error ? { error: authErrorMessage(error) } : {};
}
