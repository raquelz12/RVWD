// Filtros, orden y página de los listados de admin. Van en la URL: ?estado=en_revision&orden=date-asc&page=2
import { CONTENT_STATUS, MAX_SANCTIONS, REASON_LABEL, REPORT_STATUS, ROLE_LABEL, TARGET_LABEL, USER_STATUS } from './adminModeration';

export interface Option {
    value: string;
    label: string;
}

export type AdminSearchParams = Promise<Record<string, string | string[] | undefined>>;

export const ALL = 'all';

const fromLabels = (all: string, labels: Record<string, string | { label: string }>): Option[] => [
    { value: ALL, label: all },
    ...Object.entries(labels).map(([value, label]) => ({ value, label: typeof label === 'string' ? label : label.label })),
];

export const SANCTION_OPTIONS: Option[] = [
    { value: ALL, label: 'Todas' },
    ...Array.from({ length: MAX_SANCTIONS + 1 }, (_, n) => ({ value: String(n), label: `${n}/${MAX_SANCTIONS}` })),
];

export const REPORT_FILTERS = {
    estado: fromLabels('Todos', REPORT_STATUS),
    motivo: fromLabels('Todos', REASON_LABEL),
    sancion: SANCTION_OPTIONS,
    tipo: fromLabels('Todos', TARGET_LABEL),
};

export const USER_FILTERS = {
    estado: fromLabels('Todos', USER_STATUS),
    rol: fromLabels('Todos', ROLE_LABEL),
    sancion: SANCTION_OPTIONS,
};

export const CONTENT_FILTERS = {
    estado: fromLabels('Todos', CONTENT_STATUS),
    denuncias: [
        { value: ALL, label: 'Todas' },
        { value: 'ninguna', label: 'Sin denuncias' },
        { value: 'alguna', label: 'Con denuncias' },
        { value: 'pendientes', label: 'Con pendientes' },
    ],
    tipo: fromLabels('Todos', { rvw: TARGET_LABEL.rvw, comentario: TARGET_LABEL.comentario }),
};

export type SortDir = 'asc' | 'desc';
export interface Sort {
    key: string;
    dir: SortDir;
}
export const DEFAULT_SORT: Sort = { key: 'date', dir: 'desc' };

export const readText = (value: string | string[] | undefined) => (typeof value === 'string' ? value.trim().slice(0, 100) : '');

/** Si la URL trae algo raro, sin filtro */
export const readFilter = (value: string | string[] | undefined, options: Option[]) =>
    value !== ALL && options.some((option) => option.value === value) ? (value as string) : '';

export function readSort(value: string | string[] | undefined, keys: readonly string[]): Sort {
    const [key, dir] = typeof value === 'string' ? value.split('-') : [];
    return keys.includes(key) && (dir === 'asc' || dir === 'desc') ? { key, dir } : DEFAULT_SORT;
}

export const readPageNumber = (value: string | string[] | undefined) =>
    typeof value === 'string' && /^[1-9]\d{0,5}$/.test(value) ? Number(value) : 1;

/** Una página de un listado */
export interface AdminPage<T> {
    rows: T[];
    /** Con los filtros puestos, contando todas las páginas */
    count: number;
    /** De esos, los que hay que mirar: sin leer, nuevas o con denuncias pendientes. En usuarios no hay */
    marked: number;
    page: number;
    totalPages: number;
}
