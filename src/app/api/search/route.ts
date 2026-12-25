// Resultados del desplegable del buscador. Solo mira en nuestra base de datos, para que sea inmediato
import type { NextRequest } from 'next/server';
import { isLongEnough, parseSearchQuery, searchUsers, toPreview } from '@/app/lib/search';
import { searchMusic } from '@/lib/catalog/search';

export async function GET(request: NextRequest) {
    const query = parseSearchQuery(request.nextUrl.searchParams.get('q'));
    if (!isLongEnough(query)) return Response.json([]);
    const { hits } = await searchMusic(query, 2);
    return Response.json(toPreview({ ...hits, usuarios: searchUsers(query) }), {
        headers: { 'Cache-Control': 'private, max-age=60' },
    });
}
