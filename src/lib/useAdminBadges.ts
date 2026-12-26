'use client';

// Los contadores del menú de admin. Hay dos menús a la vez (la cabecera y la barra de abajo): comparten los datos
import { useEffect, useSyncExternalStore } from 'react';
import { usePathname } from 'next/navigation';
import { UNREAD_INBOX_COUNT } from '@/app/admin/inbox/mockInbox';
import type { AdminBadges } from '@/app/lib/adminNav';

/** Al cambiar de página no se pregunta más a menudo que esto */
const MIN_INTERVAL_MS = 30_000;

// TODO: la Bandeja sigue con datos de prueba
const EMPTY: AdminBadges = { pendingReports: 0, unreadInbox: UNREAD_INBOX_COUNT };
let state = EMPTY;
let loadedAt = 0;
const listeners = new Set<() => void>();

const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
};

/** Después de resolver algo, para que el contador no espere */
export async function refreshAdminBadges(): Promise<void> {
    loadedAt = Date.now();
    try {
        const response = await fetch('/api/admin/badges');
        if (!response.ok) return;
        const { pendingReports } = await response.json();
        state = { ...state, pendingReports };
        listeners.forEach((listener) => listener());
    } catch {
        // Sin conexión: se queda el que había
    }
}

export function useAdminBadges(): AdminBadges {
    const pathname = usePathname();
    useEffect(() => {
        if (Date.now() - loadedAt >= MIN_INTERVAL_MS) refreshAdminBadges();
    }, [pathname]);
    return useSyncExternalStore(subscribe, () => state, () => EMPTY);
}
