// Resultados del desplegable del buscador. Solo mira en nuestra base de datos, para que sea inmediato
import type { NextRequest } from 'next/server';
import { isLongEnough, parseSearchQuery, toPreview } from '@/app/lib/search';
import { searchMusic } from '@/lib/catalog/search';
import { canConnectionDo } from '@/lib/rateLimit';
import { searchUsers } from '@/lib/users';

export async function GET(request: NextRequest) {
    const query = parseSearchQuery(request.nextUrl.searchParams.get('q'));
    if (!isLongEnough(query)) return Response.json([]);
    if (!(await canConnectionDo('search'))) return new Response(null, { status: 429 });
    const [{ hits }, usuarios] = await Promise.all([searchMusic(query, 2), searchUsers(query, 2)]);
    return Response.json(toPreview({ ...hits, usuarios }), {
        headers: { 'Cache-Control': 'private, max-age=60' },
    });
}
