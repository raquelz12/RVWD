"use client";

import Link from 'next/link';
import { useState, useId, useRef, Suspense } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import './Header.css';
import GlobalSearch from '../GlobalSearch/GlobalSearch';
import NotificationDropdown from '../NotificationDropdown/NotificationDropdown';
import UnreadBadge, { bellLabel } from '../NotificationDropdown/UnreadBadge';
import AdminHeader from './AdminHeader';
import Button from '../Button/Button';
import { useModal } from '@/context/ModalContext';
import { useCurrentUser } from '@/lib/useCurrentUser';
import { useNotifications } from '@/lib/useNotifications';
import { isAdminPath } from '@/app/lib/adminNav';
import { parseSearchQuery } from '@/app/lib/search';

function HeaderContent() {
    const { openModal } = useModal();
    const { user, isPending, isAdmin } = useCurrentUser();
    const { unread } = useNotifications(user?.id ?? null);
    const pathname = usePathname();
    const searchParams = useSearchParams();
    // En /search el buscador enseña lo buscado; la key lo vacía al irse de ahí o buscar otra cosa
    const currentQuery = pathname === '/search' ? parseSearchQuery(searchParams.get('q')) : '';

    // Se guarda la ruta en la que se abrió el desplegable: al cambiar de página
    // (p. ej. con el botón atrás del navegador) deja de coincidir y queda cerrado
    const [notifOpenOn, setNotifOpenOn] = useState<string | null>(null);
    const isNotifOpen = notifOpenOn !== null && notifOpenOn === pathname;
    const setIsNotifOpen = (open: boolean) => setNotifOpenOn(open ? pathname : null);
    const notifButtonRef = useRef<HTMLButtonElement>(null);
    const notifMenuId = useId();

    const isActive = (path: string) => !!pathname && pathname.startsWith(path);
    const isFeed = isActive('/feed');
    const isProfile = isActive('/profile');

    // En /admin el header es el del panel de admin
    // (a quien no lo es, ahí le sale un 404 con la cabecera normal)
    if (isAdminPath(pathname)) {
        if (user && isAdmin) return <AdminHeader userId={user.id} pathname={pathname} />;
        if (isPending) return <HeaderFallback />;
    }

    return (
        <header className="header">
            <div className="logo"><Link href="/"><span className="red">Я</span>VWD</Link></div>
            {/* Hasta 1024px todo esto lo da la barra inferior (BottomNav) */}
            <div className="nav-links">
                <GlobalSearch key={currentQuery} initialQuery={currentQuery} />

                {user && <div className="user-profile">
                    {/* Los admin no tienen feed ni perfil: vuelven al panel */}
                    <Link
                        href={isAdmin ? '/admin/dashboard' : '/feed'}
                        className={`nav-button ${isFeed ? 'active' : ''}`}
                        aria-label={isAdmin ? 'Panel de admin' : 'Feed'}
                        aria-current={isFeed ? 'page' : undefined}
                    >
                        <span className="icon-home"></span>
                    </Link>
                    <div style={{ position: 'relative' }}>
                        <button
                            type="button"
                            ref={notifButtonRef}
                            className={`nav-button ${isNotifOpen || isActive('/notifications') ? 'active' : ''}`}
                            aria-label={bellLabel(unread)}
                            aria-expanded={isNotifOpen}
                            aria-controls={notifMenuId}
                            onClick={() => setIsNotifOpen(!isNotifOpen)}
                        >
                            <span className="icon-bell"></span>
                            <UnreadBadge unread={unread} />
                        </button>
                        {isNotifOpen && (
                            <NotificationDropdown
                                userId={user.id}
                                id={notifMenuId}
                                triggerRef={notifButtonRef}
                                onClose={() => setIsNotifOpen(false)}
                            />
                        )}
                    </div>
                    {!isAdmin && <Link
                        href="/profile"
                        className={`nav-button ${isProfile ? 'active' : ''}`}
                        aria-label="Perfil"
                        aria-current={isProfile ? 'page' : undefined}
                    >
                        <span className="icon-user"></span>
                    </Link>}
                </div>}
            </div>
            {/* Sin sesión, también en móvil. Hasta saberlo no se enseña ni una cosa ni la otra */}
            {!user && !isPending && (
                <div className="header-guest">
                    <Button type="button" variant="outline" onClick={() => openModal('login')}>Iniciar sesión</Button>
                    <Button type="button" variant="primary" onClick={() => openModal('register')}>Registrarse</Button>
                </div>
            )}
        </header>
    );
}

// usePathname y useSearchParams con cacheComponents necesitan un Suspense en rutas dinámicas
function HeaderFallback() {
    return (
        <header className="header">
            <div className="logo"><Link href="/"><span className="red">Я</span>VWD</Link></div>
        </header>
    );
}

export default function Header() {
    return (
        <Suspense fallback={<HeaderFallback />}>
            <HeaderContent />
        </Suspense>
    );
}
