// Control rápido antes de cargar la página: solo mira si hay cookie de sesión y si la web está en mantenimiento.
// Una cookie se puede inventar, así que esto no protege nada por sí solo: lo hacen requireUser y requireAdmin
// (src/lib/session.ts), que comprueban la sesión en el servidor.
import { NextResponse, type NextRequest } from 'next/server';
import { getSessionCookie } from 'better-auth/cookies';
import { isAdminPath } from '@/app/lib/adminPath';
import { isProtectedPath, loginUrl } from '@/app/lib/protectedPaths';
import { isAdminCookie, isUnderMaintenance } from '@/lib/siteGate';

/** Lo que sigue abierto en mantenimiento: la página que lo explica, entrar (para los admin) y las tareas de cada noche */
const isOpenInMaintenance = (pathname: string) =>
    pathname === '/maintenance' || pathname.startsWith('/api/auth/') || pathname.startsWith('/api/cron/');

export async function proxy(request: NextRequest) {
    const { pathname, search, searchParams } = request.nextUrl;
    const cookie = getSessionCookie(request);
    const hasCookie = cookie !== null;

    if (!isOpenInMaintenance(pathname) && (await isUnderMaintenance()) && !(await isAdminCookie(cookie))) {
        // La dirección no cambia: al recargar después, se ve la página que se quería
        if (request.method === 'GET' && !pathname.startsWith('/api/')) return NextResponse.rewrite(new URL('/maintenance', request.url));
        return NextResponse.json({ error: 'La web está en mantenimiento' }, { status: 503 });
    }

    if (pathname === '/') {
        // Con ?login se deja pasar: es donde se llega con una cookie que ya no vale
        return hasCookie && !searchParams.has('login') ? NextResponse.redirect(new URL('/feed', request.url)) : NextResponse.next();
    }
    if (hasCookie) return NextResponse.next();
    // Una ruta que no existe: se ve la página 404
    if (isAdminPath(pathname)) return NextResponse.rewrite(new URL('/no-encontrada', request.url));
    if (isProtectedPath(pathname)) return NextResponse.redirect(new URL(loginUrl(pathname + search), request.url));
    return NextResponse.next();
}

// Todo menos los archivos. Las extensiones van una a una porque un nombre de usuario puede llevar puntos.
// Tiene que ser un texto fijo: Next lo lee al compilar
export const config = {
    matcher: ['/((?!_next/|.*\\.(?:svg|png|jpg|jpeg|webp|gif|ico|txt|xml|webmanifest|woff2?)$).*)'],
};
