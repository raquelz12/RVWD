// Cliente de Better Auth para los componentes 'use client' (formularios de login, registro...).
// Habla con /api/auth en el mismo dominio, así que no necesita la URL.
import { createAuthClient } from 'better-auth/react';
import { adminClient, inferAdditionalFields, usernameClient } from 'better-auth/client/plugins';
import type { AuthError } from '@/app/lib/authErrors';
// Solo el tipo: el código del servidor no llega al navegador
import type { auth } from './auth';

export const authClient = createAuthClient({
    plugins: [usernameClient(), adminClient(), inferAdditionalFields<typeof auth>()],
});

/** Tras cambiar el nombre o el usuario: que useCurrentUser lo vuelva a pedir */
export const refreshCurrentUser = () => authClient.$store.notify('$sessionSignal');

/** Sin conexión el cliente lanza una excepción en vez de devolver `error`: así se trata como un error más */
export async function tryAuth<T extends { error: unknown }>(call: Promise<T>): Promise<T | { data: null; error: AuthError }> {
    try {
        return await call;
    } catch {
        return { data: null, error: {} };
    }
}
