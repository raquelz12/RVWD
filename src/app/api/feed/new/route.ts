// Si hay RVWs nuevas en "Para ti" desde que se abrió la página (?desde=, fecha ISO)
import type { NextRequest } from 'next/server';
import { hasNewReviews } from '@/lib/feed';
import { getSessionUser } from '@/lib/session';

export async function GET(request: NextRequest) {
    const since = new Date(request.nextUrl.searchParams.get('desde') ?? '');
    if (Number.isNaN(since.getTime())) return new Response(null, { status: 400 });
    const me = await getSessionUser();
    if (!me || me.deactivatedAt) return new Response(null, { status: 401 });
    return Response.json({ hasNew: await hasNewReviews(me.id, since) }, { headers: { 'Cache-Control': 'no-store' } });
}
