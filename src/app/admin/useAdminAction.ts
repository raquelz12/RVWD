'use client';

import { useState, useTransition } from 'react';
import { refreshAdminBadges } from '@/lib/useAdminBadges';
import { tryAction, type ActionResult } from '@/lib/tryAction';

/** Ejecuta una acción del panel: el error se queda en el modal y, si va bien, se llama a onDone */
export function useAdminAction() {
    const [pending, startTransition] = useTransition();
    const [error, setError] = useState('');
    const run = (call: () => Promise<ActionResult>, onDone?: () => void) => {
        setError('');
        startTransition(async () => {
            const result = await tryAction(call());
            if (result.error) {
                setError(result.error);
                return;
            }
            refreshAdminBadges();
            onDone?.();
        });
    };
    return { run, pending, error, setError };
}
