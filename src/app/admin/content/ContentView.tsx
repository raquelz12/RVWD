'use client';

import { useState } from 'react';
import Link from 'next/link';
import MoreMenu, { type MoreMenuItem } from '../../../../components/MoreMenu/MoreMenu';
import { DATE_OPTIONS, formatDate } from '@/app/lib/adminFilters';
import { CONTENT_FILTERS, type AdminPage } from '@/app/lib/adminLists';
import { CONTENT_STATUS, TARGET_LABEL } from '@/app/lib/adminModeration';
import { DELETED_USER } from '@/app/lib/reviewCard';
import type { AdminContentRow, ContentFilters } from '@/lib/admin/content';
import { restoreContent } from '../actions';
import FilterChip from '../FilterChip';
import ListToolbar from '../ListToolbar';
import Pagination from '../Pagination';
import SortHeader, { type SortColumn } from '../SortHeader';
import { useAdminAction } from '../useAdminAction';
import ModerateContentModal, { type ModerationAction } from './ModerateContentModal';
import '../admin-shared.css';
import './content.css';

const SORT_OPTIONS = [
    { value: 'date-desc', label: 'Más recientes' },
    { value: 'date-asc', label: 'Más antiguos' },
    { value: 'likes-desc', label: 'Más favs' },
    { value: 'reports-desc', label: 'Más denuncias' },
];

const SORTABLE_COLUMNS: SortColumn[] = [
    { key: 'likes', label: 'Favs' },
    { key: 'reports', label: 'Denuncias' },
    { key: 'date', label: 'Fecha', className: 'col-date' },
];

const EMPTY = (
    <div className="admin-empty-message">
        <p>No se encontró contenido con los filtros aplicados.</p>
    </div>
);

const hrefOf = (item: AdminContentRow) => `/admin/content/${encodeURIComponent(item.id)}`;
const authorOf = (item: AdminContentRow) => item.author?.username ?? DELETED_USER;

export default function ContentView({ rows, count, page, totalPages, filters, total, withPending }: AdminPage<AdminContentRow> & {
    filters: ContentFilters; total: number; withPending: number;
}) {
    const { run, error } = useAdminAction();
    const [modal, setModal] = useState<{ action: ModerationAction; item: AdminContentRow } | null>(null);
    const { sort } = filters;

    // La fila ya lleva al detalle, así que el menú no repite "Ver contenido".
    // Mostrar y Restaurar deshacen una acción, así que se aplican sin confirmar
    const menuItems = (item: AdminContentRow): MoreMenuItem[] => {
        const actions: MoreMenuItem[] = [
            ...(item.status === 'publicada' ? [{ label: 'Ocultar', warning: true, onClick: () => setModal({ action: 'oculta', item }) }] : []),
            ...(item.status !== 'publicada' && !item.deletedByAuthor
                ? [{ label: item.status === 'oculta' ? 'Mostrar' : 'Restaurar', onClick: () => run(() => restoreContent(item.type, item.id)) }]
                : []),
            ...(item.status !== 'eliminada' ? [{ label: 'Eliminar', danger: true, onClick: () => setModal({ action: 'eliminada', item }) }] : []),
        ];
        const links: MoreMenuItem[] = [
            ...(item.publicHref ? [{ label: 'Ver en la web', href: item.publicHref }] : []),
            ...(item.author ? [{ label: 'Ver autor', href: `/admin/users/${item.author.id}` }] : []),
            ...(item.reports > 0
                ? [{ label: `Ver denuncias (${item.reports})`, href: `/admin/reports?content=${encodeURIComponent(item.id)}` }]
                : []),
        ];
        return links.length > 0 && actions.length > 0 ? [...links, 'divider', ...actions] : [...links, ...actions];
    };

    // En la tabla, el extracto es el enlace que cubre la fila (.admin-row-link); en móvil la fila entera es el enlace
    const renderContentCell = (item: AdminContentRow, asLink = false) => {
        const text = (
            <>
                <span className="content-type">{TARGET_LABEL[item.type]}</span>
                {' · '}
                {item.subject}: «{item.excerpt}»
            </>
        );
        return (
            <div className="user-names content-cell">
                {asLink
                    ? <Link href={hrefOf(item)} className="user-fullname content-excerpt admin-row-link">{text}</Link>
                    : <span className="user-fullname content-excerpt">{text}</span>}
                <span className="user-handle">{authorOf(item)}</span>
            </div>
        );
    };
    const status = (item: AdminContentRow, className: string) => (
        <span className={`${className} content-status ${CONTENT_STATUS[item.status].className}`}>{CONTENT_STATUS[item.status].label}</span>
    );

    return (
        <div className="admin-list-container">
            <header className="admin-list-header">
                <h1 className="page-title">Contenido</h1>
                <p>
                    {total} {total === 1 ? 'publicación' : 'publicaciones'} en total
                    {withPending > 0 && ` · ${withPending} con denuncias pendientes`}
                </p>
            </header>
            <ListToolbar
                placeholder="Busca por autor o texto..."
                query={filters.q}
                filters={[
                    { name: 'estado', label: 'Estado', options: CONTENT_FILTERS.estado, value: filters.estado },
                    { name: 'denuncias', label: 'Denuncias', options: CONTENT_FILTERS.denuncias, value: filters.denuncias },
                    { name: 'tipo', label: 'Tipo', options: CONTENT_FILTERS.tipo, value: filters.tipo },
                    { name: 'fecha', label: 'Fecha', options: DATE_OPTIONS, value: filters.fecha },
                ]}
                sortOptions={SORT_OPTIONS}
                sort={sort}
                resultCount={count}
            />
            {filters.review && <FilterChip param="review" text="Comentarios de" linkText="esta RVW" href={`/admin/content/${encodeURIComponent(filters.review)}`} />}
            {error && <p className="admin-dialog-error" role="alert">{error}</p>}
            <section className="admin-table-desktop">
                <div className="admin-table-header content-grid">
                    <span className="content-col-head">Contenido</span>
                    <span className="center-col">Estado</span>
                    {SORTABLE_COLUMNS.map((column) => <SortHeader key={column.key} column={column} sort={sort} />)}
                    <span>
                        <span className="sr-only">Acciones</span>
                    </span>
                </div>
                <div className="admin-table-body">
                    {rows.map((item) => (
                        // Fila con ⋮: el enlace del extracto cubre toda la fila (.admin-row-link) y el menú queda encima
                        <div key={item.id} className={`admin-table-row content-grid ${item.status === 'eliminada' ? 'is-deleted' : ''}`}>
                            {renderContentCell(item, true)}
                            {status(item, 'center-col cell-text')}
                            <span className="center-col cell-text">{item.favs}</span>
                            <span className="center-col cell-text">
                                <span
                                    className={`content-reports ${item.pendingReports > 0 ? 'has-pending' : ''}`}
                                    title={item.pendingReports > 0 ? `${item.pendingReports} pendientes` : undefined}
                                >
                                    {item.pendingReports > 0 && <span className="pending-dot" aria-hidden="true" />}
                                    {item.reports}
                                    {item.pendingReports > 0 && <span className="sr-only"> ({item.pendingReports} pendientes)</span>}
                                </span>
                            </span>
                            <span className="center-col cell-text col-date">{formatDate(item.createdAt)}</span>
                            <MoreMenu
                                className="admin-row-menu"
                                items={menuItems(item)}
                                label={`Acciones de ${item.type === 'rvw' ? 'la RVW' : 'el comentario'} de ${authorOf(item)}`}
                            />
                        </div>
                    ))}
                    {rows.length === 0 && EMPTY}
                </div>
            </section>
            <section className="admin-list-mobile">
                {rows.map((item) => (
                    <Link href={hrefOf(item)} key={item.id} className={`admin-mobile-row ${item.status === 'eliminada' ? 'is-deleted' : ''}`}>
                        <div className="admin-mobile-left">{renderContentCell(item)}</div>
                        <div className="admin-mobile-right">
                            <div className="admin-mobile-status content-mobile-status">
                                {status(item, 'mobile-status-text')}
                                <span className={`content-mobile-reports ${item.pendingReports > 0 ? 'has-pending' : ''}`}>
                                    {item.pendingReports > 0 && <span className="pending-dot" aria-hidden="true" />}
                                    {item.reports} {item.reports === 1 ? 'denuncia' : 'denuncias'}
                                </span>
                            </div>
                            <span className="mobile-chevron" aria-hidden="true">›</span>
                        </div>
                    </Link>
                ))}
                {rows.length === 0 && EMPTY}
            </section>
            <Pagination page={page} totalPages={totalPages} label="Paginación de contenido" />

            {modal && <ModerateContentModal action={modal.action} item={modal.item} onClose={() => setModal(null)} />}
        </div>
    );
}
