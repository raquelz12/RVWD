'use client';

import Link from 'next/link';
import { formatDate } from '@/app/lib/adminFilters';
import { USER_FILTERS, type AdminPage } from '@/app/lib/adminLists';
import { ROLE_LABEL, USER_STATUS } from '@/app/lib/adminModeration';
import type { AdminUserRow, UserFilters } from '@/lib/admin/users';
import ListToolbar from '../ListToolbar';
import Pagination from '../Pagination';
import SanctionDots from '../SanctionDots';
import SortHeader, { type SortColumn } from '../SortHeader';
import '../admin-shared.css';
import './users.css';

const SORT_OPTIONS = [
    { value: 'date-desc', label: 'Más recientes' },
    { value: 'date-asc', label: 'Más antiguos' },
    { value: 'reports-desc', label: 'Más denuncias' },
    { value: 'sanctions-desc', label: 'Más sanciones' },
];

const SORTABLE_COLUMNS: SortColumn[] = [
    { key: 'reports', label: 'Denuncias' },
    { key: 'sanctions', label: 'Sanciones' },
    { key: 'date', label: 'Fecha de alta', className: 'col-date' },
];

const EMPTY = (
    <div className="admin-empty-message">
        <p>No se encontraron usuarios con los filtros aplicados.</p>
    </div>
);

export default function UsersView({ rows, count, page, totalPages, filters, total }: AdminPage<AdminUserRow> & { filters: UserFilters; total: number }) {
    const { sort } = filters;
    const status = (user: AdminUserRow, className: string) => (
        <span className={`${className} user-status ${USER_STATUS[user.status].className}`}>{USER_STATUS[user.status].label}</span>
    );
    const names = (user: AdminUserRow) => (
        <>
            <img src={user.avatar} alt="" className="user-avatar" />
            <div className="user-names">
                <span className="user-fullname">{user.name}</span>
                <span className="user-handle">{user.username}</span>
            </div>
        </>
    );

    return (
        <div className="admin-list-container">
            <header className="admin-list-header">
                <h1 className="page-title">Usuarios</h1>
                <p>{total} {total === 1 ? 'usuario' : 'usuarios'} en total</p>
            </header>
            <ListToolbar
                placeholder="Busca por usuario, email o nombre..."
                query={filters.q}
                filters={[
                    { name: 'estado', label: 'Estado', options: USER_FILTERS.estado, value: filters.estado },
                    { name: 'rol', label: 'Rol', options: USER_FILTERS.rol, value: filters.rol },
                    { name: 'sancion', label: 'Sanción', options: USER_FILTERS.sancion, value: filters.sancion },
                ]}
                sortOptions={SORT_OPTIONS}
                sort={sort}
                resultCount={count}
            />
            <section className="admin-table-desktop">
                <div className="admin-table-header users-grid">
                    <span>Usuario</span>
                    <span className="center-col">Estado</span>
                    <span className="center-col">Rol</span>
                    {SORTABLE_COLUMNS.map((column) => <SortHeader key={column.key} column={column} sort={sort} />)}
                </div>
                <div className="admin-table-body">
                    {rows.map((user) => (
                        <Link href={`/admin/users/${user.id}`} key={user.id} className="admin-table-row users-grid">
                            <div className="user-cell">{names(user)}</div>
                            {status(user, 'center-col cell-text')}
                            <span className="center-col cell-text">{ROLE_LABEL[user.role]}</span>
                            <span className="center-col cell-text">{user.reportsReceived}</span>
                            <div className="center-col">
                                <SanctionDots count={user.sanctions} />
                            </div>
                            <span className="center-col cell-text col-date">{formatDate(user.createdAt)}</span>
                        </Link>
                    ))}
                    {rows.length === 0 && EMPTY}
                </div>
            </section>
            <section className="admin-list-mobile">
                {rows.map((user) => (
                    <Link href={`/admin/users/${user.id}`} key={user.id} className="admin-mobile-row">
                        <div className="admin-mobile-left">{names(user)}</div>
                        <div className="admin-mobile-right">
                            <div className="admin-mobile-status">
                                {status(user, 'mobile-status-text')}
                                <SanctionDots count={user.sanctions} />
                            </div>
                            <span className="mobile-chevron" aria-hidden="true">›</span>
                        </div>
                    </Link>
                ))}
                {rows.length === 0 && EMPTY}
            </section>
            <Pagination page={page} totalPages={totalPages} label="Paginación de usuarios" />
        </div>
    );
}
