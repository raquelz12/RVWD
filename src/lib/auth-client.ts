// Cliente de Better Auth para los componentes 'use client' (formularios de login, registro...).
// Habla con /api/auth en el mismo dominio, así que no necesita la URL.
import { createAuthClient } from 'better-auth/react';
import { adminClient, inferAdditionalFields, usernameClient } from 'better-auth/client/plugins';
// Solo el tipo: el código del servidor no llega al navegador
import type { auth } from './auth';

export const authClient = createAuthClient({
    plugins: [usernameClient(), adminClient(), inferAdditionalFields<typeof auth>()],
});
