'use client';

import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent } from 'react';
import Link from 'next/link';
import MoreMenu, { type MoreMenuItem } from '../../../../components/MoreMenu/MoreMenu';
import Select from '../../../../components/Select/Select';
import { DATE_OPTIONS, formatDate } from '@/app/lib/adminFilters';
import type { AdminPage } from '@/app/lib/adminLists';
import {
    OPEN, STATUSES, TYPE_LABEL, categoryFilter, categoryLabel, statusClass, statusFilter, statusLabel, type InboxStatus, type InboxType,
} from '@/app/lib/inbox';
import type { InboxCounts, InboxFilters, InboxRow } from '@/lib/admin/inbox';
import ListToolbar from '../ListToolbar';
import Pagination from '../Pagination';
import SortHeader from '../SortHeader';
import { useAdminAction } from '../useAdminAction';
import { useListParams } from '../useListParams';
import { setInboxRead, setInboxStatus } from './actions';
import '../admin-shared.css';
import './inbox.css';

const TABS: { type: InboxType | null; label: string }[] = [
    { type: null, label: 'Todo' },
    { type: 'contacto', label: 'Contacto' },
    { type: 'sugerencia', label: 'Sugerencias' },
];

const SORT_OPTIONS = [
    { value: 'date-desc', label: 'Más recientes' },
    { value: 'date-asc', label: 'Más antiguos' },
];

const LONG_PRESS_MS = 500;

export default function InboxView({ rows, count, page, totalPages, filters, counts }: AdminPage<InboxRow> & { filters: InboxFilters; counts: InboxCounts }) {
    const { run, pending, error } = useAdminAction();
    const { setParams } = useListParams();
    const { type, sort } = filters;
    const categoryName = type === 'contacto' ? 'Motivo' : 'Categoría';

    // Selección múltiple
    const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
    const [mobileSelecting, setMobileSelecting] = useState(false);
    const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const longPressStart = useRef<{ x: number; y: number } | null>(null);
    const longPressFired = useRef(false);

    const clearSelection = () => {
        setSelectedIds(new Set());
        setMobileSelecting(false);
    };

    useEffect(() => () => {
        if (longPressTimer.current) clearTimeout(longPressTimer.current);
    }, []);

    const unreadCount = (tab: InboxType | null) => (tab ? counts.unread[tab] : counts.unread.contacto + counts.unread.sugerencia);

    // Solo cuenta lo que se ve: si un filtro oculta un mensaje marcado, no se le aplican las acciones
    const selectedVisible = rows.filter((m) => selectedIds.has(m.id));
    const isSelecting = selectedVisible.length > 0;
    const inMobileSelect = mobileSelecting && isSelecting;
    const selectedType = selectedVisible.every((m) => m.type === selectedVisible[0]?.type) ? selectedVisible[0]?.type : undefined;
    const allVisibleSelected = rows.length > 0 && selectedVisible.length === rows.length;

    // Escape quita la selección (salvo si se está cerrando un menú ⋮ o el panel de filtros)
    useEffect(() => {
        if (!isSelecting) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key !== 'Escape' || document.querySelector('.more-menu.is-open, .filter-sheet.open')) return;
            setSelectedIds(new Set());
            setMobileSelecting(false);
        };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [isSelecting]);

    const toggleSelected = (id: string) => {
        const next = new Set(selectedIds);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        setSelectedIds(next);
        // al desmarcar el último, se sale del modo selección en móvil
        if (!rows.some((m) => next.has(m.id))) setMobileSelecting(false);
    };

    const toggleAllVisible = () => {
        const next = new Set(selectedIds);
        rows.forEach((m) => (allVisibleSelected ? next.delete(m.id) : next.add(m.id)));
        setSelectedIds(next);
    };

    const selectedVisibleIds = selectedVisible.map((m) => m.id);
    const bulkMarkRead = (value: boolean) => run(() => setInboxRead(selectedVisibleIds, value), clearSelection);
    const bulkStatus = (status: InboxStatus) => run(() => setInboxStatus(selectedVisibleIds, status), clearSelection);

    // Mantener pulsada una fila en móvil activa la selección
    const handlePressStart = (id: string, e: ReactPointerEvent) => {
        longPressFired.current = false;
        longPressStart.current = { x: e.clientX, y: e.clientY };
        longPressTimer.current = setTimeout(() => {
            longPressFired.current = true;
            setMobileSelecting(true);
            setSelectedIds((prev) => new Set(prev).add(id));
            navigator.vibrate?.(30);
        }, LONG_PRESS_MS);
    };

    const handlePressMove = (e: ReactPointerEvent) => {
        // si el dedo se mueve es que está haciendo scroll
        const start = longPressStart.current;
        if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 10) cancelPress();
    };

    const cancelPress = () => {
        if (longPressTimer.current) clearTimeout(longPressTimer.current);
        longPressTimer.current = null;
        longPressStart.current = null;
    };

    // En móvil el enlace solo navega si no se está seleccionando
    const handleMobileClick = (m: InboxRow, e: ReactMouseEvent) => {
        if (longPressFired.current) {
            e.preventDefault();
            longPressFired.current = false;
            return;
        }
        if (inMobileSelect) {
            e.preventDefault();
            toggleSelected(m.id);
        }
    };

    const senderName = (m: InboxRow) => m.name ?? m.user?.username ?? m.email;

    // Punto rojo y texto para lectores de pantalla en los no leídos
    const renderName = (m: InboxRow) => (
        <>
            {!m.read && <span className="pending-dot inbox-unread-dot" aria-hidden="true" />}
            {senderName(m)}
            {!m.read && <span className="sr-only"> (no leído)</span>}
        </>
    );

    const renderAvatar = (m: InboxRow) =>
        m.user ? (
            <img src={m.user.avatar} alt="" className="user-avatar inbox-avatar" />
        ) : (
            <span className="user-avatar inbox-avatar inbox-avatar-initial" aria-hidden="true">
                {senderName(m).replace('@', '').charAt(0).toUpperCase()}
            </span>
        );

    const menuItems = (m: InboxRow): MoreMenuItem[] => [
        { label: 'Responder', href: `/admin/inbox/${m.id}#reply` },
        m.read
            ? { label: 'Marcar como no leído', onClick: () => run(() => setInboxRead([m.id], false)) }
            : { label: 'Marcar como leído', onClick: () => run(() => setInboxRead([m.id], true)) },
        ...(m.user ? [{ label: 'Ver usuario', href: `/admin/users/${m.user.id}` }] : []),
        'divider',
        { heading: 'Cambiar estado' },
        ...STATUSES[m.type].map(({ value, label }) => ({
            label,
            checked: m.status === value,
            onClick: () => run(() => setInboxStatus([m.id], value as InboxStatus)),
        })),
    ];

    const emptyMessage = (
        <div className="admin-empty-message">
            <p>
                {!filters.estado && !filters.q && !filters.categoria && !filters.fecha
                    ? 'No hay mensajes abiertos. ¡Todo al día!'
                    : 'No se encontraron mensajes con los filtros aplicados.'}
            </p>
        </div>
    );

    const showType = type === null;
    const gridClass = `inbox-grid ${showType ? 'with-type' : ''}`;
    const totalUnread = unreadCount(null);

    return (
        <div className="admin-list-container">
            <header className="admin-list-header">
                <h1 className="page-title">Bandeja</h1>
                <p>
                    {counts.total} {counts.total === 1 ? 'mensaje' : 'mensajes'} en total
                    {totalUnread > 0 && ` · ${totalUnread} sin leer`}
                </p>
            </header>

            <nav className="admin-tabs" aria-label="Tipo de mensaje">
                {TABS.map((t) => {
                    const count = unreadCount(t.type);
                    return (
                        <button
                            key={t.label}
                            type="button"
                            className={`admin-tab ${type === t.type ? 'active' : ''}`}
                            aria-pressed={type === t.type}
                            onClick={() => setParams({ tab: t.type ?? '', estado: '', categoria: '' })}
                        >
                            {t.label}
                            {count > 0 && (
                                <>
                                    <span className="admin-tab-count" aria-hidden="true">
                                        {count}
                                    </span>
                                    <span className="sr-only">({count} sin leer)</span>
                                </>
                            )}
                        </button>
                    );
                })}
            </nav>

            <ListToolbar
                placeholder="Busca por nombre, email o texto..."
                query={filters.q}
                filters={[
                    { name: 'estado', label: 'Estado', options: statusFilter(type), value: filters.estado, defaultValue: OPEN },
                    ...(type ? [{ name: 'categoria', label: categoryName, options: categoryFilter(type), value: filters.categoria }] : []),
                    { name: 'fecha', label: 'Fecha', options: DATE_OPTIONS, value: filters.fecha },
                ]}
                sortOptions={SORT_OPTIONS}
                sort={sort}
                resultCount={count}
            />
            {error && <p className="admin-dialog-error" role="alert">{error}</p>}

            {isSelecting && (
                <div className="inbox-bulk-bar" role="toolbar" aria-label="Acciones para los seleccionados">
                    <span className="inbox-bulk-count">
                        {selectedVisible.length} {selectedVisible.length === 1 ? 'seleccionado' : 'seleccionados'}
                    </span>
                    <div className="inbox-bulk-actions">
                        <button type="button" className="inbox-bulk-btn" disabled={pending} onClick={() => bulkMarkRead(true)}>
                            Marcar como leídos
                        </button>
                        <button type="button" className="inbox-bulk-btn" disabled={pending} onClick={() => bulkMarkRead(false)}>
                            Marcar como no leídos
                        </button>
                        {selectedType ? (
                            <Select
                                className="inbox-bulk-status"
                                options={STATUSES[selectedType]}
                                value=""
                                onChange={(val) => bulkStatus(val as InboxStatus)}
                                placeholder="Cambiar estado"
                            />
                        ) : (
                            <span className="inbox-bulk-hint">Para cambiar el estado, elige mensajes del mismo tipo</span>
                        )}
                    </div>
                    <button type="button" className="inbox-bulk-close" onClick={clearSelection} aria-label="Quitar selección">
                        ✕
                    </button>
                </div>
            )}

            <section className="admin-table-desktop">
                <div className={`admin-table-header ${gridClass}`}>
                    <span className="inbox-check-cell">
                        <input
                            type="checkbox"
                            className="inbox-checkbox"
                            checked={allVisibleSelected}
                            ref={(el) => {
                                if (el) el.indeterminate = isSelecting && !allVisibleSelected;
                            }}
                            onChange={toggleAllVisible}
                            aria-label="Seleccionar todos"
                        />
                    </span>
                    <span className="inbox-col-left">Autor</span>
                    {showType && <span className="center-col">Tipo</span>}
                    <span className="inbox-col-left">Mensaje</span>
                    <span className="center-col">
                        {type ? categoryName : 'Motivo / categoría'}
                    </span>
                    <span className="center-col">Estado</span>
                    <SortHeader column={{ key: 'date', label: 'Fecha', className: 'col-date' }} sort={sort} />
                    <span>
                        <span className="sr-only">Acciones</span>
                    </span>
                </div>
                <div className="admin-table-body">
                    {rows.map((m) => (
                        // El enlace del nombre cubre toda la fila (.admin-row-link); la casilla y el ⋮ quedan encima
                        <div
                            key={m.id}
                            className={`admin-table-row ${gridClass} ${m.read ? '' : 'is-unread'} ${selectedIds.has(m.id) ? 'is-selected' : ''}`}
                        >
                            <span className="inbox-check-cell">
                                <input
                                    type="checkbox"
                                    className="inbox-checkbox"
                                    checked={selectedIds.has(m.id)}
                                    onChange={() => toggleSelected(m.id)}
                                    aria-label={`Seleccionar mensaje de ${senderName(m)}`}
                                />
                            </span>
                            <div className="user-cell">
                                {renderAvatar(m)}
                                <div className="user-names">
                                    <Link
                                        href={`/admin/inbox/${m.id}`}
                                        className="user-fullname admin-row-link"
                                    >
                                        {renderName(m)}
                                    </Link>
                                    <span className="user-handle">{m.user && m.name ? m.user.username : m.email}</span>
                                </div>
                            </div>
                            {showType && <span className="center-col cell-text inbox-type">{TYPE_LABEL[m.type]}</span>}
                            <span className="cell-text inbox-excerpt">{m.message}</span>
                            <span className="center-col cell-text">{categoryLabel(m.type, m.category)}</span>
                            <span className={`center-col cell-text inbox-status ${statusClass(m.status)}`}>{statusLabel(m.type, m.status)}</span>
                            <span className="center-col cell-text col-date">{formatDate(m.createdAt)}</span>
                            <MoreMenu
                                className="admin-row-menu"
                                items={menuItems(m)}
                                label={`Acciones del mensaje de ${senderName(m)}`}
                            />
                        </div>
                    ))}
                    {rows.length === 0 && emptyMessage}
                </div>
            </section>

            <section className="admin-list-mobile">
                {rows.map((m) => {
                    const selected = selectedIds.has(m.id);
                    return (
                        <Link
                            href={`/admin/inbox/${m.id}`}
                            key={m.id}
                            className={`admin-mobile-row inbox-mobile-row ${m.read ? '' : 'is-unread'} ${selected ? 'is-selected' : ''}`}
                            onClick={(e) => handleMobileClick(m, e)}
                            onPointerDown={(e) => handlePressStart(m.id, e)}
                            onPointerMove={handlePressMove}
                            onPointerUp={cancelPress}
                            onPointerLeave={cancelPress}
                            onPointerCancel={cancelPress}
                            onContextMenu={(e) => e.preventDefault()}
                        >
                            <div className="admin-mobile-left">
                                {/* al seleccionar, el avatar se cambia por el círculo de marcado */}
                                {inMobileSelect ? (
                                    <span className={`inbox-mobile-check ${selected ? 'checked' : ''}`} aria-hidden="true">
                                        {selected ? '✓' : ''}
                                    </span>
                                ) : (
                                    renderAvatar(m)
                                )}
                                <div className="user-names">
                                    <span className="user-fullname">
                                        {renderName(m)}
                                        {inMobileSelect && selected && <span className="sr-only"> (seleccionado)</span>}
                                    </span>
                                    <span className="user-handle">{m.message}</span>
                                </div>
                            </div>
                            <div className="admin-mobile-right">
                                <div className="admin-mobile-status inbox-mobile-status">
                                    <span className="mobile-status-text">{categoryLabel(m.type, m.category)}</span>
                                    <span className={`inbox-mobile-state inbox-status ${statusClass(m.status)}`}>{statusLabel(m.type, m.status)}</span>
                                </div>
                                {!inMobileSelect && (
                                    <span className="mobile-chevron" aria-hidden="true">
                                        ›
                                    </span>
                                )}
                            </div>
                        </Link>
                    );
                })}
                {rows.length === 0 && emptyMessage}
            </section>

            <Pagination page={page} totalPages={totalPages} label="Paginación de la bandeja" />
        </div>
    );
}
