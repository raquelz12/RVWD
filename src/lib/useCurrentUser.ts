'use client';

import { authClient } from './auth-client';

/**
 * El usuario conectado, para decidir qué se enseña (cabecera, botones...). No protege nada:
 * eso se hace en el servidor (src/lib/session.ts). Se actualiza solo al entrar y al salir.
 */
export function useCurrentUser() {
    const { data, isPending } = authClient.useSession();
    const user = data?.user ?? null;
    return {
        user,
        /** Todavía no se sabe si hay sesión */
        isPending: isPending && !user,
        isAdmin: user?.role === 'admin',
    };
}
