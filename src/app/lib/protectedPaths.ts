/* Páginas que piden sesión. Lo usan src/proxy.ts (control rápido) y src/lib/session.ts (el de verdad) */

export const PROTECTED_PATHS = ['/feed', '/profile', '/settings', '/notifications', '/onboarding', '/recover-account'];

const isUnder = (pathname: string, path: string) => pathname === path || pathname.startsWith(`${path}/`);

export const isProtectedPath = (pathname: string) => PROTECTED_PATHS.some((path) => isUnder(pathname, path));

/** La portada con el login abierto; al entrar se vuelve a `path` */
export const loginUrl = (path: string) => `/?login=1&next=${encodeURIComponent(path)}`;

/** `next` viene en la URL y puede traer cualquier cosa: solo vale una ruta de esta web, o null */
export function safeNext(next: string | null, origin: string): string | null {
    if (!next?.startsWith('/')) return null;
    try {
        const url = new URL(next, origin);
        return url.origin === origin ? url.pathname + url.search + url.hash : null;
    } catch {
        return null;
    }
}
