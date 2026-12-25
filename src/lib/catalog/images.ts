// Fotos de artista (Wikimedia) y portadas (Cover Art Archive). Se guarda su dirección, no la imagen. Solo para el servidor.
import 'server-only';
import type { PictureCredit } from '@/db/schema/catalog';
import { apiFetch, assertMbids, chunk } from './http';

export interface ArtistPicture {
    url: string;
    credit: PictureCredit;
}

/** El autor viene en HTML */
const plainText = (html: string) =>
    html
        .replace(/<[^>]*>/g, ' ')
        .replace(/&nbsp;|&#160;/g, ' ')
        .replace(/&quot;/g, '"')
        .replace(/&#0?39;/g, "'")
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&amp;/g, '&')
        .replace(/\s+/g, ' ')
        .trim();

/** Sin los parámetros de seguimiento que añade Wikimedia */
const cleanUrl = (raw: string) => {
    const url = new URL(raw);
    return url.origin + url.pathname;
};

interface CommonsPage {
    title: string;
    imageinfo?: {
        thumburl?: string;
        descriptionurl: string;
        extmetadata?: Partial<Record<'Artist' | 'LicenseShortName' | 'LicenseUrl', { value: string }>>;
    }[];
}

/** La foto que Wikidata pone a cada artista (por su id de MusicBrainz). Los que no tienen no salen */
export async function fetchArtistPictures(mbids: string[]): Promise<Map<string, ArtistPicture>> {
    if (mbids.length === 0) return new Map();
    assertMbids(mbids);

    // Wikidata: qué archivo de Commons es la foto de cada uno
    const query = `SELECT ?mbid ?image WHERE { VALUES ?mbid { ${mbids.map((m) => `"${m}"`).join(' ')} } ?artist wdt:P434 ?mbid; wdt:P18 ?image. }`;
    const response = await apiFetch(`https://query.wikidata.org/sparql?${new URLSearchParams({ query })}`, {
        headers: { Accept: 'application/sparql-results+json' },
    });
    if (!response.ok) throw new Error(`Wikidata ha contestado ${response.status}`);
    const { results } = (await response.json()) as { results: { bindings: { mbid: { value: string }; image: { value: string } }[] } };
    const fileOf = new Map<string, string>();
    for (const { mbid, image } of results.bindings) {
        const file = decodeURIComponent(image.value.split('/Special:FilePath/')[1] ?? '').replace(/_/g, ' ');
        if (file && !fileOf.has(mbid.value)) fileOf.set(mbid.value, file);
    }
    return fetchCommonsPictures(fileOf);
}

/** De Commons: la foto a 500px, su autor y su licencia. fileOf: el nombre del archivo (sin "File:") de cada artista */
export async function fetchCommonsPictures(fileOf: Map<string, string>): Promise<Map<string, ArtistPicture>> {
    const pictures = new Map<string, ArtistPicture>();
    // Hasta 50 por petición
    const infoOf = new Map<string, ArtistPicture>();
    for (const titles of chunk([...new Set(fileOf.values())].map((file) => `File:${file}`), 50)) {
        const params = new URLSearchParams({
            action: 'query',
            format: 'json',
            formatversion: '2',
            prop: 'imageinfo',
            iiprop: 'url|extmetadata',
            iiextmetadatafilter: 'Artist|LicenseShortName|LicenseUrl',
            iiurlwidth: '500',
            titles: titles.join('|'),
        });
        const commons = await apiFetch(`https://commons.wikimedia.org/w/api.php?${params}`);
        if (!commons.ok) throw new Error(`Wikimedia Commons ha contestado ${commons.status}`);
        const { query: found } = (await commons.json()) as { query?: { pages: CommonsPage[] } };
        for (const { title, imageinfo } of found?.pages ?? []) {
            const info = imageinfo?.[0];
            const license = info?.extmetadata?.LicenseShortName?.value;
            // Sin licencia conocida no se puede usar
            if (!info?.thumburl || !license) continue;
            infoOf.set(title, {
                url: cleanUrl(info.thumburl),
                credit: {
                    author: plainText(info.extmetadata?.Artist?.value ?? '').slice(0, 200) || 'Autor desconocido',
                    license: plainText(license),
                    licenseUrl: info.extmetadata?.LicenseUrl?.value ?? null,
                    sourceUrl: cleanUrl(info.descriptionurl),
                },
            });
        }
    }
    for (const [mbid, file] of fileOf) {
        const picture = infoOf.get(`File:${file}`);
        if (picture) pictures.set(mbid, picture);
    }
    return pictures;
}

const COVERS_AT_ONCE = 8;

/** La portada de cada disco (500px), o null si no tiene */
export async function fetchCoverUrls(albumMbids: string[], timeoutMs?: number): Promise<Map<string, string | null>> {
    assertMbids(albumMbids);
    const covers = new Map<string, string | null>();
    for (const group of chunk(albumMbids, COVERS_AT_ONCE)) {
        await Promise.all(group.map(async (mbid) => {
            const url = `https://coverartarchive.org/release-group/${mbid}/front-500`;
            try {
                // Si existe, contesta con una redirección a la imagen: no hace falta descargarla
                const { status } = await apiFetch(url, { method: 'HEAD', redirect: 'manual' }, timeoutMs);
                covers.set(mbid, status === 404 ? null : url);
            } catch {
                // Sin respuesta no se sabe: se deja puesta, que casi todos tienen
                covers.set(mbid, url);
            }
        }));
    }
    return covers;
}
