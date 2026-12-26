'use client';

// Los avisos de la campana. Hay dos campanas a la vez (la cabecera y la barra de abajo): comparten los datos

import { useEffect, useSyncExternalStore } from 'react';
import { usePathname } from 'next/navigation';
import { markNotificationsRead } from '@/app/actions/notifications';
import type { NotificationItem, NotificationsResponse } from '@/app/lib/notifications';

/** Al cambiar de página o volver a la pestaña no se pregunta más a menudo que esto */
const MIN_INTERVAL_MS = 60_000;

interface State {
    /** null: aún no se han cargado */
    items: NotificationItem[] | null;
    unread: number;
    failed: boolean;
}

const EMPTY: State = { items: null, unread: 0, failed: false };
let state = EMPTY;
let ownerId: string | null = null;
let loadedAt = 0;
const listeners = new Set<() => void>();

function setState(next: State) {
    state = next;
    listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
};

async function load(): Promise<void> {
    const forUser = ownerId;
    loadedAt = Date.now();
    try {
        const response = await fetch('/api/notifications');
        if (!response.ok) throw new Error(String(response.status));
        const body: NotificationsResponse = await response.json();
        // Mientras tanto puede haber salido o entrado otra persona
        if (ownerId === forUser) setState({ ...body, failed: false });
    } catch {
        if (ownerId === forUser) setState({ ...state, failed: true });
    }
}

function loadIfOld() {
    if (ownerId && !document.hidden && Date.now() - loadedAt >= MIN_INTERVAL_MS) load();
}

/** Marca como leídos los que se están viendo. Su punto se queda hasta la próxima carga; el de la campana, no */
export async function seeNotifications(ids: string[], withRequests = false): Promise<void> {
    if (ids.length === 0 && !withRequests) return;
    try {
        setState({ ...state, unread: await markNotificationsRead(ids, withRequests) });
    } catch {
        // Sin conexión: se quedan sin leer
    }
}

/** Al abrir la campana: los últimos, y se dan por vistos */
export async function openNotifications(): Promise<void> {
    await load();
    if (!state.failed) await seeNotifications((state.items ?? []).filter((item) => !item.read).map((item) => item.id));
}

/** userId: el de la sesión, o null si no hay */
export function useNotifications(userId: string | null): State {
    const pathname = usePathname();

    useEffect(() => {
        if (ownerId !== userId) {
            ownerId = userId;
            loadedAt = 0;
            setState(EMPTY);
        }
        loadIfOld();
    }, [userId, pathname]);

    useEffect(() => {
        document.addEventListener('visibilitychange', loadIfOld);
        return () => document.removeEventListener('visibilitychange', loadIfOld);
    }, []);

    return useSyncExternalStore(subscribe, () => state, () => EMPTY);
}
