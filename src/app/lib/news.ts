// Las novedades de la web, que se escriben en Admin > Ajustes. Se leen con src/lib/news.ts
export interface NewsItem {
    id: string;
    title: string;
    body: string;
    /** Sale también en /suggestions */
    fromSuggestion: boolean;
    /** YYYY-MM-DD */
    date: string;
}

export const NEWS_TITLE_MAX = 80;
export const NEWS_BODY_MAX = 300;
/** Las que se enseñan en Descubrir y en Sugerencias */
export const NEWS_SHOWN = 5;
