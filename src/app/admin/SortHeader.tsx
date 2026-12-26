'use client';

import type { Sort } from '@/app/lib/adminLists';
import { useListParams } from './useListParams';

export interface SortColumn {
    key: string;
    label: string;
    className?: string;
}

/** Cabecera de columna ordenable. Primer clic: de mayor a menor; segundo clic en la misma columna: al revés */
export default function SortHeader({ column, sort }: { column: SortColumn; sort: Sort }) {
    const { setParams } = useListParams();
    const isActive = sort.key === column.key;
    const next = isActive && sort.dir === 'desc' ? 'asc' : 'desc';
    return (
        <span
            className={`center-col ${column.className ?? ''}`}
            aria-sort={isActive ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
        >
            <button
                type="button"
                className={`sort-header-btn ${isActive ? 'active' : ''}`}
                onClick={() => setParams({ orden: `${column.key}-${next}` })}
            >
                {column.label}
                <span className="sort-arrow" aria-hidden="true">{isActive ? (sort.dir === 'asc' ? '▲' : '▼') : '▾'}</span>
            </button>
        </span>
    );
}
