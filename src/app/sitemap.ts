import type { MetadataRoute } from 'next';
import { connection } from 'next/server';
import { getPublicReviewLinks } from '@/lib/reviews';
import { SITE_URL } from '@/lib/seo';
import { mediaHref } from './lib/reviewCard';

const PAGES = ['/', '/about', '/rules', '/contact', '/suggestions', '/legal', '/privacy'];

/** Las páginas informativas, las RVWs públicas y la música que tiene alguna. Los perfiles no */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
    // En cada visita: una RVW que deja de ser pública tiene que salir de aquí
    await connection();
    const reviews = await getPublicReviewLinks();
    const music = new Set(reviews.map(({ type, targetId }) => mediaHref(type, targetId)));
    return [
        ...PAGES.map((path) => ({ url: SITE_URL + path })),
        ...[...music].map((path) => ({ url: SITE_URL + path })),
        ...reviews.map(({ id, changedAt }) => ({ url: `${SITE_URL}/reviews/${id}`, lastModified: changedAt })),
    ];
}
