'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import FilterSheet from '../../../components/FilterSheet/FilterSheet';
import SearchBar from '../../../components/SearchBar/SearchBar';
import Select from '../../../components/Select/Select';
import { ALL, type Option, type Sort } from '@/app/lib/adminLists';
import { useListParams } from './useListParams';

const SEARCH_DELAY_MS = 300;

export interface ListFilter {
    /** Su parámetro en la URL */
    name: string;
    label: string;
    options: Option[];
    value: string;
    /** La opción que vale cuando no se ha elegido nada, si no es "todos" */
    defaultValue?: string;
}

interface ListToolbarProps {
    placeholder: string;
    query: string;
    filters: ListFilter[];
    /** Para móvil, donde no hay cabeceras de columna */
    sortOptions: Option[];
    sort: Sort;
    resultCount: number;
}

/** Buscador y filtros de los listados de admin */
export default function ListToolbar({ placeholder, query, filters, sortOptions, sort, resultCount }: ListToolbarProps) {
    const { setParams } = useListParams();
    const [showMobileFilters, setShowMobileFilters] = useState(false);
    const closeFilters = useCallback(() => setShowMobileFilters(false), []);
    const activeCount = filters.filter((filter) => filter.value).length;

    // Lo escrito va por delante de la URL. Si la búsqueda cambia desde fuera (un enlace), manda la URL
    const [text, setText] = useState(query);
    const [sent, setSent] = useState(query);
    const [lastQuery, setLastQuery] = useState(query);
    if (query !== lastQuery) {
        setLastQuery(query);
        if (query !== sent) {
            setSent(query);
            setText(query);
        }
    }
    const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
    useEffect(() => () => clearTimeout(timer.current), []);
    const search = (value: string) => {
        setText(value);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => {
            setSent(value.trim());
            setParams({ q: value.trim() });
        }, SEARCH_DELAY_MS);
    };

    return (
        <section className="admin-list-toolbar">
            <div className="search-and-mobile-filter">
                <SearchBar placeholder={placeholder} value={text} onChange={(e) => search(e.target.value)} />
                <button
                    type="button"
                    className={`mobile-filter-btn ${activeCount > 0 ? 'active' : ''}`}
                    onClick={() => setShowMobileFilters(true)}
                    aria-label="Mostrar filtros"
                    aria-expanded={showMobileFilters}
                >
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                        <path d="M3 4a1 1 0 0 1 1-1h16a1 1 0 0 1 .8 1.6L14 13.33V20a1 1 0 0 1-1.45.89l-2-1A1 1 0 0 1 10 19v-5.67L3.2 4.6A1 1 0 0 1 3 4z" />
                    </svg>
                    {activeCount > 0 && <span className="mobile-filter-badge">{activeCount}</span>}
                </button>
            </div>
            <FilterSheet
                open={showMobileFilters}
                onClose={closeFilters}
                onClear={() => setParams(Object.fromEntries(filters.map((filter) => [filter.name, ''])))}
                resultCount={resultCount}
            >
                <div className="admin-filters-group">
                    {filters.map(({ name, label, options, value, defaultValue }) => (
                        <div key={name} className="admin-filter-field">
                            <span className="admin-filter-label">{label}</span>
                            <Select
                                options={options}
                                value={value || defaultValue || ''}
                                onChange={(selected) => setParams({ [name]: selected === ALL || selected === defaultValue ? '' : selected })}
                                placeholder={label}
                            />
                        </div>
                    ))}
                    {/* solo en móvil: en escritorio se ordena con las cabeceras */}
                    <div className="admin-filter-field admin-sort-field">
                        <span className="admin-filter-label">Ordenar por</span>
                        <Select
                            options={sortOptions}
                            value={`${sort.key}-${sort.dir}`}
                            onChange={(value) => setParams({ orden: value })}
                            placeholder="Ordenar por"
                        />
                    </div>
                </div>
            </FilterSheet>
        </section>
    );
}
