/** Aparte de adminNav.ts para que src/proxy.ts cargue solo esto */
export const isAdminPath = (pathname: string | null) =>
    !!pathname && (pathname === '/admin' || pathname.startsWith('/admin/'));
