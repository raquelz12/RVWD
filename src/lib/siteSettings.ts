// Los ajustes de la web, guardados en site_setting. Solo para el servidor.
import 'server-only';
import { inArray, sql } from 'drizzle-orm';
import { cacheLife, cacheTag } from 'next/cache';
import { db } from '@/db';
import { siteSetting } from '@/db/schema';
import { DEFAULT_SITE_SETTINGS, type SiteSettings } from '@/app/lib/siteSettings';

/** Al guardarlos, updateTag(SITE_SETTINGS_TAG) los pone al día en todas las páginas */
export const SITE_SETTINGS_TAG = 'site-settings';

const KEYS = Object.keys(DEFAULT_SITE_SETTINGS) as (keyof SiteSettings)[];

/** Directamente de la base de datos: para el panel y para decidir si se puede crear una cuenta */
export async function readSiteSettings(): Promise<SiteSettings> {
    const rows = await db.select({ key: siteSetting.key, value: siteSetting.value }).from(siteSetting).where(inArray(siteSetting.key, KEYS));
    return { ...DEFAULT_SITE_SETTINGS, ...Object.fromEntries(rows.map(({ key, value }) => [key, value])) };
}

/** Para las páginas públicas: guardados hasta que un admin los cambie */
export async function getSiteSettings(): Promise<SiteSettings> {
    'use cache';
    cacheTag(SITE_SETTINGS_TAG);
    cacheLife('days');
    return readSiteSettings();
}

/** null borra el ajuste: vuelve a valer el de partida */
export function saveSiteSetting<K extends keyof SiteSettings>(key: K, value: SiteSettings[K], adminId: string) {
    if (value === null) return db.delete(siteSetting).where(inArray(siteSetting.key, [key]));
    return db.insert(siteSetting).values({ key, value, updatedBy: adminId })
        .onConflictDoUpdate({ target: siteSetting.key, set: { value, updatedBy: adminId, updatedAt: sql`now()` } });
}
