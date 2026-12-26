'use client';

import Link from 'next/link';
import MoreMenu, { type MoreMenuItem } from '../../../../components/MoreMenu/MoreMenu';
import { DATE_OPTIONS, formatDate } from '@/app/lib/adminFilters';
import { REPORT_FILTERS, type AdminPage } from '@/app/lib/adminLists';
import { REASON_LABEL, REPORT_STATUS, TARGET_LABEL } from '@/app/lib/adminModeration';
import { DELETED_USER } from '@/app/lib/reviewCard';
import type { AdminReportRow, ReportFilters } from '@/lib/admin/reports';
import { resolveReport } from '../actions';
import FilterChip from '../FilterChip';
import ListToolbar from '../ListToolbar';
import Pagination from '../Pagination';
import SanctionDots from '../SanctionDots';
import SortHeader from '../SortHeader';
import { useAdminAction } from '../useAdminAction';
import '../admin-shared.css';
import './reports.css';

const SORT_OPTIONS = [
    { value: 'date-desc', label: 'Más recientes' },
    { value: 'date-asc', label: 'Más antiguas' },
    { value: 'sanctions-desc', label: 'Más sanciones' },
];

const EMPTY = (
    <div className="admin-empty-message">
        <p>No se encontraron denuncias con los filtros aplicados.</p>
    </div>
);

const nameOf = (report: AdminReportRow) => report.user?.name ?? DELETED_USER;

export default function ReportsView({ rows, count, page, totalPages, filters, total, unseen }: AdminPage<AdminReportRow> & {
    filters: ReportFilters; total: number; unseen: number;
}) {
    const { run, error } = useAdminAction();
    const { sort } = filters;

    // Aplicarla, solo desde la ficha: pide una nota interna
    const discard = (id: string) =>
        run(() => resolveReport(id, { resolution: 'descartada', note: '', notifyReporter: true, notifyReported: false }));

    const menuItems = (report: AdminReportRow): MoreMenuItem[] => [
        { label: 'Ver denuncia', href: `/admin/reports/${report.id}` },
        ...(report.user ? [{ label: 'Ver usuario', href: `/admin/users/${report.user.id}` }] : []),
        ...(report.contentHref && report.type !== 'perfil' ? [{ label: 'Ver contenido', href: report.contentHref }] : []),
        ...(report.status === 'en_revision'
            ? (['divider', { label: 'Descartar', danger: true, onClick: () => discard(report.id) }] as MoreMenuItem[])
            : []),
    ];

    // Punto rojo y texto para lectores de pantalla en las denuncias que aún no se han abierto
    const renderName = (report: AdminReportRow) => (
        <>
            {report.isNew && <span className="pending-dot report-new-dot" aria-hidden="true" />}
            <span className="sr-only">Denuncia a </span>
            {nameOf(report)}
            {report.isNew && <span className="sr-only"> (nueva)</span>}
        </>
    );
    const avatar = (report: AdminReportRow) => <img src={report.user?.avatar ?? '/default-avatar.svg'} alt="" className="user-avatar" />;
    const status = (report: AdminReportRow, className: string) => (
        <span className={`${className} report-status ${REPORT_STATUS[report.status].className}`}>{REPORT_STATUS[report.status].label}</span>
    );

    return (
        <div className="admin-list-container">
            <header className="admin-list-header">
                <h1 className="page-title">Denuncias</h1>
                <p>
                    {total} {total === 1 ? 'denuncia' : 'denuncias'} en total
                    {unseen > 0 && ` · ${unseen} ${unseen === 1 ? 'nueva' : 'nuevas'}`}
                </p>
            </header>
            <ListToolbar
                placeholder="Busca por usuario o nombre..."
                query={filters.q}
                filters={[
                    { name: 'estado', label: 'Estado', options: REPORT_FILTERS.estado, value: filters.estado },
                    { name: 'motivo', label: 'Motivo', options: REPORT_FILTERS.motivo, value: filters.motivo },
                    { name: 'sancion', label: 'Sanción', options: REPORT_FILTERS.sancion, value: filters.sancion },
                    { name: 'tipo', label: 'Contenido', options: REPORT_FILTERS.tipo, value: filters.tipo },
                    { name: 'fecha', label: 'Fecha', options: DATE_OPTIONS, value: filters.fecha },
                ]}
                sortOptions={SORT_OPTIONS}
                sort={sort}
                resultCount={count}
            />
            {filters.content && (
                <FilterChip param="content" text="Denuncias de" linkText="este contenido" href={`/admin/content/${encodeURIComponent(filters.content)}`} />
            )}
            {error && <p className="admin-dialog-error" role="alert">{error}</p>}
            <section className="admin-table-desktop">
                <div className="admin-table-header reports-grid">
                    <span>Usuario</span>
                    <span className="center-col">Estado</span>
                    <span className="center-col">Motivo</span>
                    <SortHeader column={{ key: 'sanctions', label: 'Sanciones' }} sort={sort} />
                    <span className="center-col">Contenido</span>
                    <SortHeader column={{ key: 'date', label: 'Fecha', className: 'col-date' }} sort={sort} />
                    <span>
                        <span className="sr-only">Acciones</span>
                    </span>
                </div>
                <div className="admin-table-body">
                    {rows.map((report) => (
                        // Fila con ⋮: el enlace del nombre cubre toda la fila (.admin-row-link) y el menú queda encima
                        <div key={report.id} className={`admin-table-row reports-grid ${report.isNew ? 'report-is-new' : ''}`}>
                            <div className="user-cell">
                                {avatar(report)}
                                <div className="user-names">
                                    <Link href={`/admin/reports/${report.id}`} className="user-fullname admin-row-link">{renderName(report)}</Link>
                                    <span className="user-handle">{report.user?.username}</span>
                                </div>
                            </div>
                            {status(report, 'center-col cell-text')}
                            <span className="center-col cell-text">{REASON_LABEL[report.reason]}</span>
                            <div className="center-col">
                                <SanctionDots count={report.user?.sanctions ?? 0} />
                            </div>
                            <span className="center-col cell-text">{TARGET_LABEL[report.type]}</span>
                            <span className="center-col cell-text col-date">{formatDate(report.createdAt)}</span>
                            <MoreMenu className="admin-row-menu" items={menuItems(report)} label={`Acciones de la denuncia a ${nameOf(report)}`} />
                        </div>
                    ))}
                    {rows.length === 0 && EMPTY}
                </div>
            </section>
            <section className="admin-list-mobile">
                {rows.map((report) => (
                    <Link href={`/admin/reports/${report.id}`} key={report.id} className={`admin-mobile-row ${report.isNew ? 'report-is-new' : ''}`}>
                        <div className="admin-mobile-left">
                            {avatar(report)}
                            <div className="user-names">
                                <span className="user-fullname">{renderName(report)}</span>
                                <span className="user-handle">{report.user?.username}</span>
                            </div>
                        </div>
                        <div className="admin-mobile-right">
                            <div className="admin-mobile-status">
                                {status(report, 'mobile-status-text')}
                                <SanctionDots count={report.user?.sanctions ?? 0} />
                            </div>
                            <span className="mobile-chevron" aria-hidden="true">›</span>
                        </div>
                    </Link>
                ))}
                {rows.length === 0 && EMPTY}
            </section>
            <Pagination page={page} totalPages={totalPages} label="Paginación de denuncias" />
        </div>
    );
}
