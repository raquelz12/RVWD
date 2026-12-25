'use client';

import SearchResults from '../SearchResults/SearchResults';
import { SHORT_QUERY_HINT, isLongEnough } from '@/app/lib/search';
import type { MusicSearch } from '@/lib/useMusicSearch';
import type { MusicPick } from '@/types/music';
import './MusicResults.css';

interface MusicResultsProps {
    search: MusicSearch;
    onSelect: (item: MusicPick) => void;
    /** Los que ya están elegidos salen desactivados, con este texto */
    isTaken?: (item: MusicPick) => boolean;
    takenText?: string;
    className?: string;
}

/* Desplegable para elegir música. Debajo, un botón para buscar lo que aún no tenemos */
export default function MusicResults({ search, onSelect, isTaken, takenText = '', className }: MusicResultsProps) {
    const { query, items, status, searchOutside } = search;

    let emptyText = 'Buscando…';
    if (!isLongEnough(query)) emptyText = SHORT_QUERY_HINT;
    else if (status === 'error') emptyText = 'No se ha podido buscar.';
    else if (status === 'fuera') emptyText = `No se encontró «${query}»`;
    else if (status !== null) emptyText = `Aún no tenemos «${query}»`;

    let buttonText = `¿No está? Buscar «${query}» en toda la música`;
    if (status === 'buscando-fuera') buttonText = 'Buscando en toda la música…';
    else if (status === 'tarde') buttonText = 'Está tardando demasiado. Volver a probar';
    else if (status === 'error') buttonText = 'Volver a probar';

    return (
        <SearchResults
            className={className}
            notFound={emptyText}
            items={items.map((item) => {
                const taken = isTaken?.(item) ?? false;
                return {
                    key: item.id,
                    title: item.title,
                    sub: taken ? takenText : item.subtitle,
                    imageUrl: item.imageUrl,
                    disabled: taken,
                    onSelect: () => onSelect(item),
                };
            })}
            footer={status !== null && status !== 'fuera' && (
                // aria-disabled y no disabled: así no pierde el foco mientras busca
                <button
                    type="button"
                    className="search-result-item music-results-more"
                    aria-disabled={status === 'buscando-fuera'}
                    aria-live="polite"
                    onClick={searchOutside}
                >
                    {buttonText}
                </button>
            )}
        />
    );
}
