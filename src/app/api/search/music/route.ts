// Resultados para elegir música (crear RVW, onboarding y top 4 del perfil). Con ?fuera=1 pregunta también a
// MusicBrainz, y eso pide sesión: su cola es una sola para toda la web
import type { NextRequest } from 'next/server';
import { PICKER_LIMIT, isLongEnough, parseSearchQuery, parseSearchType, type MusicSearchResponse } from '@/app/lib/search';
import { importFromMusicBrainz, searchMusic } from '@/lib/catalog/search';
import { getSessionUser } from '@/lib/session';

export async function GET(request: NextRequest) {
    const params = request.nextUrl.searchParams;
    const query = parseSearchQuery(params.get('q'));
    const type = parseSearchType(params.get('tipo'));
    if (!type || type === 'usuarios' || !isLongEnough(query)) return new Response(null, { status: 400 });

    let outside: Awaited<ReturnType<typeof importFromMusicBrainz>> | undefined;
    if (params.has('fuera')) {
        const me = await getSessionUser();
        if (!me) return new Response(null, { status: 401 });
        outside = await importFromMusicBrainz(query, me.id, [type]);
    }
    const { hits } = await searchMusic(query, PICKER_LIMIT, outside?.found);
    const body: MusicSearchResponse = {
        items: hits[type].map(({ id, title, sub, imageUrl }) => ({ id, title, subtitle: sub, imageUrl })),
        isComplete: outside?.isComplete ?? true,
    };
    return Response.json(body, { headers: { 'Cache-Control': 'no-store' } });
}
