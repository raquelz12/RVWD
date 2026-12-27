'use client';

import { useState, useEffect, useId, useRef, Suspense } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import './BottomNav.css';
import { useModal } from '@/context/ModalContext';
import NotificationDropdown from '../NotificationDropdown/NotificationDropdown';
import UnreadBadge, { bellLabel } from '../NotificationDropdown/UnreadBadge';
import GlobalSearch from '../GlobalSearch/GlobalSearch';
import BottomNavAdmin from '../BottomNavAdmin/BottomNavAdmin';
import { isAdminPath } from '@/app/lib/adminNav';
import { useCurrentUser } from '@/lib/useCurrentUser';
import { useNotifications } from '@/lib/useNotifications';
import { parseSearchQuery } from '@/app/lib/search';

function BottomNavContent() {
    const { openModal } = useModal();
    const { user, isPending, isAdmin } = useCurrentUser();
    const { unread } = useNotifications(user?.id ?? null);
    const pathname = usePathname();
    const searchParams = useSearchParams();
    // En /search el buscador se abre con lo buscado
    const isSearchPage = pathname === '/search';
    const currentQuery = isSearchPage ? parseSearchQuery(searchParams.get('q')) : '';

    // Se guarda la ruta en la que se abrieron las notificaciones: al cambiar de página dejan de coincidir y quedan cerradas
    const [notifOpenOn, setNotifOpenOn] = useState<string | null>(null);
    const isNotifOpen = notifOpenOn !== null && notifOpenOn === pathname;
    const setIsNotifOpen = (open: boolean) => setNotifOpenOn(open ? pathname : null);
    // Igual con la barra de búsqueda: se cierra sola al cambiar de página
    const [searchOpenOn, setSearchOpenOn] = useState<string | null>(null);
    const isSearchOpen = searchOpenOn !== null && searchOpenOn === pathname;
    const setIsSearchOpen = (open: boolean) => setSearchOpenOn(open ? pathname : null);
    const navRef = useRef<HTMLElement>(null);
    const searchPanelRef = useRef<HTMLDivElement>(null);
    const notifButtonRef = useRef<HTMLButtonElement>(null);
    const notifMenuId = useId();

    const toggleNotifMenu = () => {
        setIsSearchOpen(false);
        setIsNotifOpen(!isNotifOpen);
    };

    const toggleSearch = () => {
        setIsNotifOpen(false);
        setIsSearchOpen(!isSearchOpen);
    };

    // La barra de búsqueda también se cierra al tocar fuera de la barra inferior y del buscador, o pulsar Escape
    useEffect(() => {
        if (!isSearchOpen) return;
        const handlePointerDown = (event: PointerEvent) => {
            const target = event.target as Node;
            if (navRef.current?.contains(target) || searchPanelRef.current?.contains(target)) return;
            setSearchOpenOn(null);
        };
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') setSearchOpenOn(null);
        };
        document.addEventListener('pointerdown', handlePointerDown);
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('pointerdown', handlePointerDown);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [isSearchOpen]);

    // El buscador se apoya justo encima de lo que esté más arriba: el teclado o la barra inferior.
    // - Sin teclado: encima de la barra.
    // - iPhone con teclado: la zona visible acaba donde la página, y la barra sigue a la vista: encima de la barra.
    // - Android con teclado: la zona visible acaba en el teclado y la barra queda detrás: encima del teclado.
    // Todo en coordenadas de la página (las de position: fixed); --search-bottom es el borde de abajo del buscador
    useEffect(() => {
        const viewport = window.visualViewport;
        const panel = searchPanelRef.current;
        const nav = navRef.current;
        if (!isSearchOpen || !panel || !nav) return;

        const GAP = 10;
        const update = () => {
            const visibleBottom = viewport ? viewport.offsetTop + viewport.height : window.innerHeight;
            const navTop = window.innerHeight - parseFloat(getComputedStyle(nav).bottom) - nav.offsetHeight;
            panel.style.setProperty('--search-bottom', `${Math.round(Math.min(visibleBottom, navTop) - GAP)}px`);
        };

        update();
        viewport?.addEventListener('resize', update);
        viewport?.addEventListener('scroll', update);
        window.addEventListener('resize', update);
        return () => {
            viewport?.removeEventListener('resize', update);
            viewport?.removeEventListener('scroll', update);
            window.removeEventListener('resize', update);
        };
    }, [isSearchOpen]);

    const isActive = (path: string) => {
        if (!pathname) return false;
        return pathname.includes(path);
    };

    // En /admin la barra es la del panel de admin
    // (a quien no lo es, ahí le sale un 404 con la barra normal)
    if (isAdminPath(pathname)) {
        if (isAdmin) return <BottomNavAdmin pathname={pathname} />;
        if (isPending) return <nav className="bottom-nav"></nav>;
    }
    // Sin sesión: portada en vez de feed, y sin campana ni perfil (el login está en la cabecera)
    const isGuest = !user && !isPending;

    const createButton = (
        <button type="button" className="primary-action" onClick={() => openModal('add')} aria-label="Crear RVW">
            <img src="/logo.svg" alt="" className="icon-logo-img" />
        </button>
    );

    return (
        <>
        {/* Fuera del <nav>: la barra tiene transform y backdrop-filter, y con eso un hijo fijo
            se colocaría respecto a la barra y no respecto a la pantalla */}
        {isSearchOpen && (
            <div className="bottom-search-panel" ref={searchPanelRef}>
                {/* onNavigate: buscando desde /search la ruta no cambia, así que se cierra a mano */}
                <GlobalSearch
                    direction="up"
                    initialQuery={currentQuery}
                    autoFocus
                    barClassName="bottom-search-bar"
                    onNavigate={() => setIsSearchOpen(false)}
                />
            </div>
        )}
        <nav className="bottom-nav" ref={navRef} aria-label="Navegación principal">
            {isGuest ? (
                <Link
                    href="/"
                    className={`bottom-item ${pathname === '/' ? 'active' : ''}`}
                    aria-label="Inicio"
                    aria-current={pathname === '/' ? 'page' : undefined}
                >
                    <span className="icon-home"></span>
                </Link>
            ) : (
                <Link
                    href={isAdmin ? '/admin/dashboard' : '/feed'}
                    className={`bottom-item ${isActive('/feed') ? 'active' : ''}`}
                    aria-label={isAdmin ? 'Panel de admin' : 'Feed'}
                    aria-current={isActive('/feed') ? 'page' : undefined}
                >
                    <span className="icon-home"></span>
                </Link>
            )}
            {isGuest && createButton}
            <button
                type="button"
                className={`bottom-item bottom-search-btn ${isSearchOpen || isSearchPage ? 'active' : ''}`}
                onClick={toggleSearch}
                aria-label={isSearchOpen ? 'Cerrar búsqueda' : 'Buscar'}
                aria-expanded={isSearchOpen}
            >
                <span className="icon-search"></span>
            </button>
            {!isGuest && (
                <>
                    {/* Los admin no publican RVWs ni tienen perfil */}
                    {!isAdmin && createButton}
                    <button
                        type="button"
                        ref={notifButtonRef}
                        className={`bottom-item ${isNotifOpen || isActive('/notifications') ? 'active' : ''}`}
                        onClick={toggleNotifMenu}
                        aria-label={bellLabel(unread)}
                        aria-expanded={isNotifOpen}
                        aria-controls={notifMenuId}
                    >
                        <span className="icon-bell"></span>
                        <UnreadBadge unread={unread} />
                    </button>
                    {!isAdmin && <Link
                        href="/profile"
                        className={`bottom-item ${isActive('/profile') ? 'active' : ''}`}
                        aria-label="Perfil"
                        aria-current={isActive('/profile') ? 'page' : undefined}
                    >
                        <span className="icon-user"></span>
                    </Link>}
                </>
            )}
            {/* Se abre encima de la barra, con su mismo ancho (igual que la búsqueda) */}
            {isNotifOpen && user && (
                <NotificationDropdown
                    userId={user.id}
                    id={notifMenuId}
                    triggerRef={notifButtonRef}
                    onClose={() => setIsNotifOpen(false)}
                />
            )}

        </nav>
        </>
    );
}

export default function BottomNav() {
    return (
        <Suspense fallback={<nav className="bottom-nav"></nav>}>
            <BottomNavContent />
        </Suspense>
    );
}
