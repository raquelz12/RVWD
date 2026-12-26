'use client';

import { useEffect, useRef, useState } from 'react';
import { isLongEnough, parseSearchQuery, type MusicSearchResponse, type SearchType } from '@/app/lib/search';
import type { MusicPick } from '@/types/music';

/** Espera tras la última letra antes de preguntar al servidor */
const TYPING_DELAY = 200;

/** catalogo: solo se ha mirado en lo nuestro; fuera: también en MusicBrainz; tarde: MusicBrainz no ha contestado a tiempo */
type Status = 'catalogo' | 'buscando-fuera' | 'fuera' | 'tarde' | 'error';

async function fetchMusic(type: SearchType, query: string, outside: boolean, signal: AbortSignal): Promise<MusicSearchResponse> {
    const response = await fetch(`/api/search/music?tipo=${type}&q=${encodeURIComponent(query)}${outside ? '&fuera=1' : ''}`, { signal });
    if (!response.ok) throw new Error(String(response.status));
    return response.json();
}

export interface MusicSearch {
    query: string;
    items: MusicPick[];
    /** null: aún no ha llegado la respuesta de lo que hay escrito */
    status: Status | null;
    searchOutside: () => void;
}

/** Busca música mientras se escribe. Con type null o menos de 2 letras no pregunta nada */
export function useMusicSearch(type: Exclude<SearchType, 'usuarios'> | null, text: string): MusicSearch {
    const query = parseSearchQuery(text);
    const [result, setResult] = useState<{ type: SearchType; query: string; items: MusicPick[]; status: Status } | null>(null);
    const controller = useRef<AbortController | null>(null);

    useEffect(() => {
        if (!type || !isLongEnough(query)) return;
        // Al cambiar lo escrito se cancela todo lo pendiente, también la búsqueda fuera
        const current = new AbortController();
        controller.current = current;
        const timer = setTimeout(async () => {
            try {
                const { items } = await fetchMusic(type, query, false, current.signal);
                if (!current.signal.aborted) setResult({ type, query, items, status: 'catalogo' });
            } catch {
                if (!current.signal.aborted) setResult({ type, query, items: [], status: 'error' });
            }
        }, TYPING_DELAY);
        return () => {
            clearTimeout(timer);
            current.abort();
        };
    }, [type, query]);

    // Mientras llegan los nuevos se dejan los anteriores, para que el desplegable no parpadee
    const shown = isLongEnough(query) && result?.type === type ? result : null;
    const status = shown?.query === query ? shown.status : null;

    const searchOutside = async () => {
        const current = controller.current;
        if (!type || !shown || !current || status === null || status === 'buscando-fuera') return;
        setResult({ ...shown, status: 'buscando-fuera' });
        try {
            const { items, isComplete } = await fetchMusic(type, query, true, current.signal);
            if (!current.signal.aborted) setResult({ type, query, items, status: isComplete ? 'fuera' : 'tarde' });
        } catch {
            if (!current.signal.aborted) setResult({ ...shown, status: 'error' });
        }
    };

    return { query, items: shown?.items ?? [], status, searchOutside };
}
