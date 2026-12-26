'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useAdminBadges } from '@/lib/useAdminBadges';
import { useLogout } from '@/lib/useLogout';
import {
    ADMIN_BOTTOM_LINKS,
    ADMIN_MORE_LINKS,
    getBadge,
    isActivePath,
} from '@/app/lib/adminNav';
import '../BottomNav/BottomNav.css';
import './BottomNavAdmin.css';

interface Props {
    pathname: string | null;
}

export default function BottomNavAdmin({ pathname }: Props) {
    const { logout, label: logoutLabel } = useLogout();
    const badges = useAdminBadges();
    // Se guarda la ruta en la que se abrió el menú "Más": al cambiar de página deja de coincidir y queda cerrado
    const [moreOpenOn, setMoreOpenOn] = useState<string | null>(null);
    const isMoreOpen = moreOpenOn !== null && moreOpenOn === pathname;
    const setIsMoreOpen = (open: boolean) => setMoreOpenOn(open ? pathname : null);
    const navRef = useRef<HTMLElement>(null);
    const closeMore = () => setIsMoreOpen(false);

    // También se cierra al tocar fuera de la barra o pulsar Escape
    useEffect(() => {
        if (!isMoreOpen) return;
        const handlePointerDown = (event: PointerEvent) => {
            if (navRef.current && !navRef.current.contains(event.target as Node)) {
                setMoreOpenOn(null);
            }
        };
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') setMoreOpenOn(null);
        };
        document.addEventListener('pointerdown', handlePointerDown);
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('pointerdown', handlePointerDown);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [isMoreOpen]);

    const isMoreActive = ADMIN_MORE_LINKS.some((l) => isActivePath(pathname, l.href));


    return (
        <nav className="bottom-nav bottom-nav-admin" aria-label="Navegación de admin" ref={navRef}>
            {ADMIN_BOTTOM_LINKS.map((link) => {
                const badge = getBadge(link.href, badges);
                return (
                    <Link
                        key={link.href}
                        href={link.href}
                        className={`bottom-item ${isActivePath(pathname, link.href) ? 'active' : ''}`}
                        aria-label={badge?.count ? `${link.label} (${badge.count} pendientes)` : link.label}
                    >
                        <span className={link.icon}></span>
                        {badge?.count ? <span className="bottom-badge">{badge.count}</span> : null}
                        {badge?.dot ? <span className="bottom-dot" aria-hidden="true" /> : null}
                    </Link>
                );
            })}
            <button
                type="button"
                className={`bottom-item ${isMoreActive || isMoreOpen ? 'active' : ''}`}
                onClick={() => setIsMoreOpen(!isMoreOpen)}
                aria-label="Más opciones"
                aria-controls="admin-more-menu"
                aria-expanded={isMoreOpen}
            >
                <span className="icon-ellipsis"></span>
            </button>
            {/* Desplegable encima de los tres puntos, como el de notificaciones */}
            {isMoreOpen && (
                <div className="admin-more-menu" id="admin-more-menu">
                    <ul className="admin-more-list">
                        {ADMIN_MORE_LINKS.map((link) => (
                            <li key={link.href}>
                                <Link
                                    href={link.href}
                                    className={`admin-more-item ${isActivePath(pathname, link.href) ? 'active' : ''}`}
                                    onClick={closeMore}
                                >
                                    <span className={link.icon}></span>
                                    <span className="admin-more-label">{link.label}</span>
                                    <span className="admin-more-chevron" aria-hidden="true">›</span>
                                </Link>
                            </li>
                        ))}
                        <li className="admin-more-divider" aria-hidden="true" />
                        <li>
                            <button className="admin-more-item danger" onClick={logout}>
                                <span className="icon-logout"></span>
                                <span className="admin-more-label">{logoutLabel}</span>
                            </button>
                        </li>
                    </ul>
                </div>
            )}
        </nav>
    );
}
