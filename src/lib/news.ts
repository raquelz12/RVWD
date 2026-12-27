// Las novedades de la web. Solo para el servidor.
import 'server-only';
import { desc, eq } from 'drizzle-orm';
import { cacheLife, cacheTag } from 'next/cache';
import { db } from '@/db';
import { newsItem } from '@/db/schema';
import { NEWS_SHOWN, type NewsItem } from '@/app/lib/news';
import { toDay } from './dates';

/** Al cambiarlas, updateTag(NEWS_TAG) las pone al día en las páginas */
export const NEWS_TAG = 'news';

const toItem = ({ id, title, body, fromSuggestion, createdAt }: typeof newsItem.$inferSelect): NewsItem =>
    ({ id, title, body, fromSuggestion, date: toDay(createdAt) });

/** Todas, directamente de la base de datos: para el panel */
export async function readNews(): Promise<NewsItem[]> {
    return (await db.select().from(newsItem).orderBy(desc(newsItem.createdAt))).map(toItem);
}

/** Las últimas, para las páginas. onlySuggestions: solo las que vienen de una sugerencia */
export async function getLatestNews(onlySuggestions = false): Promise<NewsItem[]> {
    'use cache';
    cacheTag(NEWS_TAG);
    cacheLife('days');
    const rows = await db.select().from(newsItem)
        .where(onlySuggestions ? eq(newsItem.fromSuggestion, true) : undefined)
        .orderBy(desc(newsItem.createdAt))
        .limit(NEWS_SHOWN);
    return rows.map(toItem);
}
