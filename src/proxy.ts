// Control rápido antes de cargar la página: solo mira si hay cookie de sesión, sin ir a la base de datos.
// Una cookie se puede inventar, así que esto no protege nada por sí solo: lo hacen requireUser y requireAdmin
// (src/lib/session.ts), que comprueban la sesión en el servidor.
import { NextResponse, type NextRequest } from 'next/server';
import { getSessionCookie } from 'better-auth/cookies';
import { isAdminPath } from '@/app/lib/adminPath';
import { isProtectedPath, loginUrl } from '@/app/lib/protectedPaths';

export function proxy(request: NextRequest) {
    const { pathname, search, searchParams } = request.nextUrl;
    const hasCookie = getSessionCookie(request) !== null;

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

// Tienen que ser textos fijos: Next los lee al compilar. Las mismas rutas que PROTECTED_PATHS, la portada y /admin
export const config = {
    matcher: [
        '/',
        '/feed/:path*',
        '/profile/:path*',
        '/settings/:path*',
        '/notifications/:path*',
        '/onboarding/:path*',
        '/recover-account/:path*',
        '/admin/:path*',
    ],
};
