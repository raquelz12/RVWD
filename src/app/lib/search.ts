// Lo común del buscador de toda la web (header, barra inferior, portada y /search).
// La música se busca en el servidor: src/lib/catalog/search.ts
import { fold } from '@/utils/fold';
import { listPublicUsers, userHref, usernameSlug } from './publicUsers';

export type SearchType = 'canciones' | 'albumes' | 'artistas' | 'usuarios';

export const SEARCH_TYPES: { id: SearchType; label: string; empty: string }[] = [
    { id: 'canciones', label: 'Canciones', empty: 'canciones' },
    { id: 'albumes', label: 'Álbumes', empty: 'álbumes' },
    { id: 'artistas', label: 'Artistas', empty: 'artistas' },
    { id: 'usuarios', label: 'Usuarios', empty: 'usuarios' },
];

/** Lo que se pone delante del subtítulo en el desplegable */
const LABELS = { cancion: 'Canción', album: 'Álbum', ep: 'EP', single: 'Single' };

export const MAX_QUERY_LENGTH = 100;

export interface SearchHit {
    key: string;
    type: SearchType;
    /** Cómo se enseña en su tarjeta (canciones y álbumes) */
    card?: 'cancion' | 'album' | 'ep' | 'single';
    title: string;
    /** Artista (canciones y álbumes) o @usuario (usuarios) */
    sub: string;
    imageUrl: string;
    href: string;
}

export type SearchResultsByType = Record<SearchType, SearchHit[]>;

/** El texto de ?q= (sin espacios a los lados y con un máximo de caracteres); si viene repetido, el primero */
export function parseSearchQuery(raw: string | string[] | undefined | null): string {
    const value = Array.isArray(raw) ? raw[0] : raw;
    return (value ?? '').trim().slice(0, MAX_QUERY_LENGTH).trim();
}

/** ?tipo= válido o null (= "Todo") */
export function parseSearchType(raw: string | string[] | undefined | null): SearchType | null {
    const value = Array.isArray(raw) ? raw[0] : raw;
    return SEARCH_TYPES.find((t) => t.id === value)?.id ?? null;
}

export const searchHref = (query: string, type: SearchType | null = null) =>
    `/search?q=${encodeURIComponent(query)}${type ? `&tipo=${type}` : ''}`;

/** Letras mínimas para buscar: con una sola salen demasiados resultados */
export const MIN_QUERY_LENGTH = 2;

export const isLongEnough = (query: string) => query.trim().length >= MIN_QUERY_LENGTH;

/** Los elementos en los que algún texto contiene lo buscado (sin mayúsculas ni tildes).
 *  Primero los que empiezan por lo buscado; dentro de cada grupo se queda el orden original */
export function filterByQuery<T>(items: T[], query: string, texts: (item: T) => string[]): T[] {
    const q = fold(query.trim());
    if (!q) return [];
    const matches = items.flatMap((item) => {
        const folded = texts(item).map(fold);
        if (!folded.some((t) => t.includes(q))) return [];
        return [{ item, starts: folded.some((t) => t.startsWith(q)) }];
    });
    // sort es estable
    matches.sort((a, b) => Number(b.starts) - Number(a.starts));
    return matches.map(({ item }) => item);
}

/** Resultados como mucho en los desplegables de elegir algo (crear RVW, onboarding, top 4 del perfil):
 *  si hay más, se afina escribiendo más letras */
export const PICKER_LIMIT = 5;

/** Aviso del desplegable mientras hay menos de 2 letras */
export const SHORT_QUERY_HINT = `Escribe al menos ${MIN_QUERY_LENGTH} letras`;

/** Para esos desplegables: nada con menos de 2 letras y como mucho PICKER_LIMIT resultados */
export const searchPicker = <T,>(items: T[], query: string, texts: (item: T) => string[]): T[] =>
    isLongEnough(query) ? filterByQuery(items, query, texts).slice(0, PICKER_LIMIT) : [];

/** Texto del desplegable sin resultados: el aviso de las 2 letras o el "no se encontró" */
export const pickerEmptyText = (query: string, notFound: string) =>
    isLongEnough(query) ? notFound : SHORT_QUERY_HINT;

/** Usuarios por nombre y por @usuario, con o sin la @. Los perfiles desactivados no salen.
 *  TODO: usuarios de prueba hasta que los perfiles públicos sean reales (paso 5) */
export function searchUsers(query: string): SearchHit[] {
    const q = usernameSlug(query.trim());
    if (!isLongEnough(q)) return [];
    const active = listPublicUsers().filter((u) => u.status === 'activa');
    return filterByQuery(active, q, (u) => [u.name, usernameSlug(u.username)]).map((u) => ({
        key: `usuario-${u.id}`, type: 'usuarios', title: u.name, sub: u.username, imageUrl: u.avatarUrl, href: userHref(u.username),
    }));
}

export const countResults = (results: SearchResultsByType) =>
    SEARCH_TYPES.reduce((total, t) => total + results[t.id].length, 0);

export type PreviewHit = SearchHit & { label: string };

/** Los primeros resultados para el desplegable: hasta 2 de cada tipo, 6 en total */
export const toPreview = (results: SearchResultsByType): PreviewHit[] =>
    SEARCH_TYPES.flatMap((t) => results[t.id].slice(0, 2))
        .slice(0, 6)
        .map((hit) => ({
            ...hit,
            label: hit.type === 'artistas' ? 'Artista' : `${hit.card ? LABELS[hit.card] : 'Usuario'} · ${hit.sub}`,
        }));
