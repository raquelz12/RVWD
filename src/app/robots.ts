import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/seo';

/**
 * Lo que los buscadores no deben abrir: cada búsqueda pregunta a MusicBrainz. El resto de lo privado lleva NO_INDEX,
 * que solo funciona si pueden abrirlo. El panel no se nombra aquí: este archivo lo lee cualquiera
 */
export default function robots(): MetadataRoute.Robots {
    return { rules: { userAgent: '*', disallow: ['/api/', '/search'] }, sitemap: `${SITE_URL}/sitemap.xml` };
}
