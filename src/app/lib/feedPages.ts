// Lo que va en la URL del feed: ?ver=2 (cuántas tandas) en "Para ti" y ?tipo=albumes en el top de "Descubrir"
export const REVIEWS_PER_BATCH = 10;

export const FEED_FILTERS = [
    { value: 'todo', label: 'Todo' },
    { value: 'canciones', label: 'Canciones' },
    { value: 'albumes', label: 'Álbumes' },
    { value: 'artistas', label: 'Artistas' },
] as const;

export type FeedFilter = (typeof FEED_FILTERS)[number]['value'];

export type FeedSearchParams = Promise<Record<string, string | string[] | undefined>>;

export const parseFilter = (value: unknown): FeedFilter => FEED_FILTERS.find((filter) => filter.value === value)?.value ?? 'todo';

export const parseBatches = (value: unknown): number => (typeof value === 'string' && /^[1-9]\d?$/.test(value) ? Number(value) : 1);

export const filterHref = (filter: FeedFilter) => `/feed?tab=descubrir${filter === 'todo' ? '' : `&tipo=${filter}`}`;
