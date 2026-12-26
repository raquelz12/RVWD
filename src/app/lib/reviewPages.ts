// Orden y página de las listas de RVWs. Van en la URL: ?orden=alta_nota&page=2
export const REVIEWS_PER_PAGE = 5;

export const SORT_OPTIONS = [
    { value: 'recientes', label: 'Más recientes' },
    { value: 'antiguas', label: 'Más antiguas' },
    { value: 'alta_nota', label: 'Mayor puntuación' },
    { value: 'baja_nota', label: 'Menor puntuación' },
] as const;

export type ReviewSort = (typeof SORT_OPTIONS)[number]['value'];
export const DEFAULT_SORT: ReviewSort = 'recientes';

export type ReviewSearchParams = Promise<Record<string, string | string[] | undefined>>;

export interface ReviewPage {
    sort: ReviewSort;
    page: number;
    totalPages: number;
}

/** Si la URL trae algo raro, se usa el valor por defecto */
export async function readReviewPage(searchParams: ReviewSearchParams, total: number): Promise<ReviewPage> {
    const { orden, page } = await searchParams;
    const totalPages = Math.max(1, Math.ceil(total / REVIEWS_PER_PAGE));
    const wanted = typeof page === 'string' && /^\d+$/.test(page) ? Number(page) : 1;
    return {
        sort: SORT_OPTIONS.find((option) => option.value === orden)?.value ?? DEFAULT_SORT,
        page: Math.min(Math.max(wanted, 1), totalPages),
        totalPages,
    };
}
