// Lo que marca el menú de admin: denuncias sin resolver
import { countReports } from '@/lib/admin/reports';
import { getSessionUser } from '@/lib/session';

export async function GET() {
    const me = await getSessionUser();
    if (!me?.isAdmin) return new Response(null, { status: 404 });
    const { pending } = await countReports();
    return Response.json({ pendingReports: pending }, { headers: { 'Cache-Control': 'no-store' } });
}
