'use client';

import { useState } from 'react';
import { authClient, tryAuth } from './auth-client';

/** Cerrar sesión: borra la sesión en el servidor y su cookie, y lleva al inicio. `label` es el texto del botón */
export function useLogout() {

    const [status, setStatus] = useState<'idle' | 'pending' | 'failed'>('idle');

    const logout = async () => {
        if (status === 'pending') return;
        setStatus('pending');
        const { error } = await tryAuth(authClient.signOut());
        // Si falla, la sesión sigue abierta: hay que decirlo y no salir como si nada
        if (error) {
            setStatus('failed');
            return;
        }
        // Carga completa y no router.push: así no queda en memoria ninguna página privada ya visitada
        window.location.assign('/');
    };

    const label = { idle: 'Cerrar sesión', pending: 'Cerrando sesión…', failed: 'No se ha podido. Reintentar' }[status];
    return { logout, label, pending: status === 'pending', failed: status === 'failed' };
}
