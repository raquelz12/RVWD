import type { Metadata } from 'next';
import { Suspense } from 'react';
import Link from 'next/link';
import MediaCard from '../../../components/MediaCard/MediaCard';
import ArtistCard from '../../../components/ArtistCard/ArtistCard';
import Tabs from '../../../components/Tabs/Tabs';
import {
    MIN_QUERY_LENGTH,
    SEARCH_TYPES,
    countResults,
    isLongEnough,
    parseSearchQuery,
    parseSearchType,
    searchHref,
    type SearchHit,
    type SearchResultsByType,
    type SearchType,
} from '../lib/search';
import { importMusic, searchMusic } from '@/lib/catalog/search';
import { canConnectionDo, TOO_MANY } from '@/lib/rateLimit';
import { getSessionUser } from '@/lib/session';
import { searchUsers } from '@/lib/users';
import './search.css';
import { NO_INDEX } from '@/lib/seo';

export const metadata: Metadata = { title: 'Buscar', robots: NO_INDEX };

type SearchParams = Promise<{ q?: string | string[]; tipo?: string | string[] }>;

/** Cuántos resultados de cada tipo se enseñan en "Todo" (el resto, en su pestaña) */
const SECTION_LIMIT = 4;

/** Resultados como mucho de cada tipo: si hay más, se afina escribiendo más palabras */
const MAX_RESULTS = 48;

/** Cómo va la búsqueda en MusicBrainz e iTunes */
type OutsideSearch = 'buscando' | 'terminada' | 'fallida';

export default function SearchPage({ searchParams }: { searchParams: SearchParams }) {
    // Con cacheComponents, los searchParams solo se conocen en runtime, así que van dentro de un Suspense
    return (
        <main className="search-page">
            <Suspense fallback={<p className="search-page-message" role="status">Buscando…</p>}>
                <SearchContent searchParams={searchParams} />
            </Suspense>
        </main>
    );
}

async function SearchContent({ searchParams }: { searchParams: SearchParams }) {
    const params = await searchParams;
    const query = parseSearchQuery(params.q);
    // ?tipo= que no existe: se ve "Todo"
    const type = parseSearchType(params.tipo);

    if (!isLongEnough(query)) {
        return (
            <>
                <h1 className="page-title search-page-title">Buscar</h1>
                <p className="search-page-message">
                    {query === ''
                        ? 'Escribe en el buscador para encontrar canciones, álbumes, artistas o usuarios.'
                        : `Escribe al menos ${MIN_QUERY_LENGTH} letras para buscar.`}
                </p>
            </>
        );
    }

    if (!(await canConnectionDo('search'))) {
        return (
            <>
                <h1 className="page-title search-page-title">Buscar</h1>
                <p className="search-page-message" role="status">{TOO_MANY}</p>
            </>
        );
    }

    const [{ hits, isExact, isIncomplete }, users] = await Promise.all([
        searchMusic(query, MAX_RESULTS + 1),
        searchUsers(query, MAX_RESULTS + 1),
    ]);
    const results = { ...hits, usuarios: users };
    if (isExact && !isIncomplete) return <Results query={query} type={type} results={results} outside="terminada" />;
    // Primero lo que ya tenemos; cuando contestan fuera se cambia por la lista completa
    return (
        <Suspense
            key={`${type}-${query}`}
            fallback={<Results query={query} type={type} results={results} outside="buscando" />}
        >
            <OutsideResults query={query} type={type} users={users} hasArtist={isExact} />
        </Suspense>
    );
}

interface OutsideResultsProps {
    query: string;
    type: SearchType | null;
    users: SearchHit[];
    /** Ya está el artista buscado: solo falta completar su discografía */
    hasArtist: boolean;
}

async function OutsideResults({ query, type, users, hasArtist }: OutsideResultsProps) {
    const me = await getSessionUser();
    const { found, isComplete } = await importMusic(query, me?.id ?? null, hasArtist ? [] : undefined);
    const { hits } = await searchMusic(query, MAX_RESULTS + 1, found);
    return <Results query={query} type={type} results={{ ...hits, usuarios: users }} outside={isComplete ? 'terminada' : 'fallida'} />;
}

interface ResultsProps {
    query: string;
    type: SearchType | null;
    /** Con uno más de MAX_RESULTS si hay más de los que se enseñan */
    results: SearchResultsByType;
    outside: OutsideSearch;
}

const countLabel = (count: number) => (count > MAX_RESULTS ? `${MAX_RESULTS}+` : String(count));

function Results({ query, type, results, outside }: ResultsProps) {
    const total = countResults(results);
    const title = <h1 className="page-title search-page-title">Resultados de «{query}»</h1>;
    const status = outside !== 'terminada' && (
        <p className="search-page-message" role="status">
            {outside === 'buscando'
                ? 'Buscando más música… Puede tardar unos segundos.'
                : 'La búsqueda de más música está tardando demasiado. Vuelve a cargar la página en un momento.'}
        </p>
    );

    if (total === 0) {
        return (
            <>
                {title}
                {status || (
                    <p className="search-page-message">
                        No hay resultados para «{query}». Revisa cómo está escrito o prueba con otras palabras.
                    </p>
                )}
            </>
        );
    }

    const shown = SEARCH_TYPES.reduce((sum, t) => sum + Math.min(results[t.id].length, MAX_RESULTS), 0);
    const totalLabel = shown < total ? `${shown}+` : String(total);
    const tabs = [
        { id: 'todo', label: <TabLabel text="Todo" count={totalLabel} />, href: searchHref(query) },
        ...SEARCH_TYPES.map((t) => ({
            id: t.id,
            label: <TabLabel text={t.label} count={countLabel(results[t.id].length)} />,
            href: searchHref(query, t.id),
        })),
    ];

    return (
        <>
            {title}
            <Tabs tabs={tabs} currentTab={type ?? 'todo'} label="Tipo de resultado" />
            {status}

            {type === null ? (
                SEARCH_TYPES.filter((t) => results[t.id].length > 0).map((t) => (
                    <section key={t.id} className="search-page-section" aria-labelledby={`search-${t.id}`}>
                        <div className="search-page-section-header">
                            <h2 id={`search-${t.id}`} className="section-title">{t.label}</h2>
                            {results[t.id].length > SECTION_LIMIT && (
                                <Link href={searchHref(query, t.id)} className="inline-link">
                                    Ver todos ({countLabel(results[t.id].length)})
                                </Link>
                            )}
                        </div>
                        <ResultList type={t.id} hits={results[t.id].slice(0, SECTION_LIMIT)} />
                    </section>
                ))
            ) : results[type].length === 0 ? (
                outside === 'terminada' && <p className="search-page-message">
                    No hay {SEARCH_TYPES.find((t) => t.id === type)?.empty} para «{query}».{' '}
                    <Link href={searchHref(query)} className="inline-link">Ver todos los resultados</Link>
                </p>
            ) : (
                <section className="search-page-section" aria-labelledby={`search-${type}`}>
                    <h2 id={`search-${type}`} className="sr-only">{SEARCH_TYPES.find((t) => t.id === type)?.label}</h2>
                    <ResultList type={type} hits={results[type].slice(0, MAX_RESULTS)} />
                    {results[type].length > MAX_RESULTS && (
                        <p className="search-page-message">Hay más resultados. Añade el artista u otra palabra para afinar.</p>
                    )}
                </section>
            )}
        </>
    );
}

function TabLabel({ text, count }: { text: string; count: string }) {
    return (
        <>
            {text} <span className="search-page-tab-count">{count}</span>
        </>
    );
}

function ResultList({ type, hits }: { type: SearchType; hits: SearchHit[] }) {
    if (type === 'usuarios') {
        return (
            <ul className="search-page-users">
                {hits.map((hit) => (
                    <li key={hit.key}>
                        <Link href={hit.href} className="search-page-user">
                            <img src={hit.imageUrl} alt="" className="search-page-user-avatar" />
                            <span className="search-page-user-info">
                                <span className="search-page-user-name">{hit.title}</span>
                                <span className="search-page-user-username">{hit.sub}</span>
                            </span>
                        </Link>
                    </li>
                ))}
            </ul>
        );
    }

    if (type === 'artistas') {
        return (
            <ul className="search-page-grid search-page-artists">
                {hits.map((hit) => (
                    <li key={hit.key}>
                        <ArtistCard name={hit.title} imageUrl={hit.imageUrl} href={hit.href} />
                    </li>
                ))}
            </ul>
        );
    }

    return (
        <ul className="search-page-grid">
            {hits.map((hit) => (
                <li key={hit.key}>
                    <MediaCard
                        type={hit.card ?? 'cancion'}
                        title={hit.title}
                        artist={hit.sub}
                        imageUrl={hit.imageUrl}
                        forceShowInfo
                        href={hit.href}
                    />
                </li>
            ))}
        </ul>
    );
}
