import { getAccountExport } from '@/lib/accountExport';
import { getSessionUser } from '@/lib/session';

/** Descargar mis datos: lo que hay guardado de la cuenta */
export async function GET() {
    const me = await getSessionUser();
    if (!me) return Response.json({ error: 'Inicia sesión para descargar tus datos.' }, { status: 401 });

    return new Response(JSON.stringify(await getAccountExport(me.id), null, 2), {
        headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Content-Disposition': `attachment; filename="rvwd-${me.username}.json"`,
            'Cache-Control': 'private, no-store',
        },
    });
}
