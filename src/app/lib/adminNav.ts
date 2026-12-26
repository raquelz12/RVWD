// Navegación del panel de admin: una sola fuente para el header y la barra inferior.
export { isAdminPath } from './adminPath';

export const isActivePath = (pathname: string | null, href: string) =>
    !!pathname && (pathname === href || pathname.startsWith(`${href}/`));

export interface AdminNavLink {
    href: string;
    label: string;
    icon: string;
}

export const ADMIN_SETTINGS_LINK: AdminNavLink = { href: '/admin/settings', label: 'Ajustes', icon: 'icon-gear' };

export const ADMIN_LINKS: AdminNavLink[] = [
    { href: '/admin/dashboard', label: 'Dashboard', icon: 'icon-home' },
    { href: '/admin/users', label: 'Usuarios', icon: 'icon-users' },
    { href: '/admin/reports', label: 'Denuncias', icon: 'icon-flag' },
    { href: '/admin/content', label: 'Contenido', icon: 'icon-newspaper' },
    { href: '/admin/inbox', label: 'Bandeja', icon: 'icon-inbox' },
    { href: '/admin/stats', label: 'Estadísticas', icon: 'icon-chart' },
];

const byHref = (href: string) => ADMIN_LINKS.find((l) => l.href === href)!;

export const ADMIN_BOTTOM_LINKS: AdminNavLink[] = [
    { ...byHref('/admin/dashboard'), label: 'Inicio' },
    byHref('/admin/reports'),
    byHref('/admin/users'),
    byHref('/admin/inbox'),
];

export const ADMIN_MORE_LINKS: AdminNavLink[] = [
    byHref('/admin/content'),
    byHref('/admin/stats'),
    ADMIN_SETTINGS_LINK,
];

/** Los da useAdminBadges */
export interface AdminBadges {
    pendingReports: number;
    unreadInbox: number;
}

export const getBadge = (href: string, badges: AdminBadges): { count?: number; dot?: boolean } | null => {
    if (href === '/admin/reports' && badges.pendingReports > 0) {
        return { count: badges.pendingReports };
    }
    if (href === '/admin/inbox' && badges.unreadInbox > 0) {
        return { dot: true };
    }
    return null;
};
