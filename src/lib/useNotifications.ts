'use client';

// Los avisos de la campana. Hay dos campanas a la vez (la cabecera y la barra de abajo): comparten los datos

import { useEffect, useSyncExternalStore } from 'react';
import { usePathname } from 'next/navigation';
import { markAllNotificationsRead, markNotificationsRead } from '@/app/actions/notifications';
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
/** Sube al empezar y al acabar de marcar: lo que se pidió antes trae los avisos como estaban */
let marks = 0;
/** Los ya vistos. Con la campana abierta conservan su punto, para saber cuáles son nuevos */
const seenIds = new Set<string>();
let isOpen = false;
const listeners = new Set<() => void>();

function setState(next: State) {
    state = next;
    listeners.forEach((listener) => listener());
}

const withDots = (items: NotificationItem[] | null) =>
    items && items.map((item) => (seenIds.has(item.id) ? { ...item, read: !isOpen } : item));

export const getNotificationsState = () => state;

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
        let body: NotificationsResponse;
        let before: number;
        do {
            before = marks;
            const response = await fetch('/api/notifications');
            if (!response.ok) throw new Error(String(response.status));
            body = await response.json();
        } while (before !== marks);
        // Mientras tanto puede haber salido o entrado otra persona
        if (ownerId === forUser) setState({ items: withDots(body.items), unread: body.unread, failed: false });
    } catch {
        if (ownerId === forUser) setState({ ...state, failed: true });
    }
}

function loadIfOld() {
    if (ownerId && !document.hidden && Date.now() - loadedAt >= MIN_INTERVAL_MS) load();
}

/** ids: los que se están viendo. mark: los marca en el servidor y devuelve cuántos quedan sin leer */
async function see(ids: string[], mark: () => Promise<number>): Promise<void> {
    const forUser = ownerId;
    marks++;
    try {
        const unread = await mark();
        if (ownerId !== forUser) return;
        ids.forEach((id) => seenIds.add(id));
        setState({ ...state, items: withDots(state.items), unread });
    } catch {
        // Sin conexión: se quedan sin leer, y se vuelve a preguntar en cuanto se pueda
        loadedAt = 0;
    } finally {
        marks++;
    }
}

/** Marca como leídos los que se están viendo en la página */
export async function seeNotifications(ids: string[], withRequests = false): Promise<void> {
    if (ids.length > 0 || withRequests) await see(ids, () => markNotificationsRead(ids, withRequests));
}

/** Al abrir la campana: enseña los últimos y los da todos por vistos, también los que no caben */
export async function openNotifications(): Promise<void> {
    isOpen = true;
    await load();
    const { items, unread, failed } = state;
    if (failed || !items?.length || unread === 0) return;
    await see(items.filter((item) => !item.read).map((item) => item.id), () => markAllNotificationsRead(items[0].date));
}

/** Al cerrarla, los vistos pierden su punto */
export function closeNotifications(): void {
    isOpen = false;
    setState({ ...state, items: withDots(state.items) });
}

/** userId: el de la sesión, o null si no hay */
export function useNotifications(userId: string | null): State {
    const pathname = usePathname();

    useEffect(() => {
        if (ownerId !== userId) {
            ownerId = userId;
            loadedAt = 0;
            seenIds.clear();
            setState(EMPTY);
        }
        loadIfOld();
    }, [userId, pathname]);

    useEffect(() => {
        document.addEventListener('visibilitychange', loadIfOld);
        return () => document.removeEventListener('visibilitychange', loadIfOld);
    }, []);

    return useSyncExternalStore(subscribe, getNotificationsState, () => EMPTY);
}
