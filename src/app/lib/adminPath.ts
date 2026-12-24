/** Aparte de adminNav.ts para que src/proxy.ts no cargue los datos de prueba del panel */
export const isAdminPath = (pathname: string | null) =>
    !!pathname && (pathname === '/admin' || pathname.startsWith('/admin/'));
