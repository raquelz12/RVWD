'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Button from '../../../../../components/Button/Button';
import MoreMenu, { type MoreMenuItem } from '../../../../../components/MoreMenu/MoreMenu';
import Rvw from '../../../../../components/Rvw/Rvw';
import Select from '../../../../../components/Select/Select';
import { formatDate } from '@/app/lib/adminFilters';
import { ROLE_LABEL, USER_STATUS, type UserRole } from '@/app/lib/adminModeration';
import { userHref } from '@/app/lib/users';
import type { AdminUserDetail } from '@/lib/admin/users';
import AccountDialogs, { suspensionItems, type AccountDialog } from '../../AccountDialogs';
import { HistoryPanel, SanctionsPanel, statusText } from '../../AccountPanels';
import AdminDialog from '../../AdminDialog';
import { deleteUserAccount, setUserRole } from '../../actions';
import { useAdminAction } from '../../useAdminAction';
import '../../admin-shared.css';

const ROLE_OPTIONS = Object.entries(ROLE_LABEL).map(([value, label]) => ({ value, label }));

/** isSelf: la cuenta del propio admin, con la que no puede hacer nada desde aquí */
export default function UserDetail({ user, isSelf, suspendDays }: { user: AdminUserDetail; isSelf: boolean; suspendDays: number[] }) {
    const router = useRouter();
    const [dialog, setDialog] = useState<AccountDialog | null>(null);
    const [ownDialog, setOwnDialog] = useState<'role' | 'delete' | null>(null);
    const [role, setRole] = useState<UserRole>(user.role);
    const { run, pending, error, setError } = useAdminAction();
    const firstName = user.name.split(' ')[0];
    // Para sancionar a un admin, antes hay que quitarle el rol
    const isAdmin = user.role === 'admin';

    const openOwn = (next: 'role' | 'delete') => {
        setError('');
        setRole(user.role);
        setOwnDialog(next);
    };
    const closeOwn = () => setOwnDialog(null);

    const menuItems: MoreMenuItem[] = [
        { label: 'Ver perfil público', href: userHref(user.username) },
        { label: 'Ver su contenido', href: `/admin/content?q=${encodeURIComponent(user.username)}` },
        ...(isSelf ? [] : [{ label: 'Cambiar rol', onClick: () => openOwn('role') }]),
        ...(isAdmin ? [] : ([
            'divider',
            ...suspensionItems(user, setDialog),
            { label: 'Eliminar cuenta', danger: true, onClick: () => openOwn('delete') },
        ] as MoreMenuItem[])),
    ];

    return (
        <div className="admin-detail-container">
            <div className="admin-detail-topbar">
                <Button className="back-btn" onClick={() => router.push('/admin/users')} variant="text">Volver a usuarios</Button>
            </div>

            <header className="admin-detail-header-row">
                <div className="admin-detail-person">
                    <img src={user.avatar} alt="" className="admin-detail-avatar" />
                    <div className="admin-detail-info">
                        <div className="admin-detail-name-row">
                            <h1 className="page-title">{user.name}</h1>
                            <MoreMenu items={menuItems} label={`Más opciones para ${user.name}`} />
                        </div>
                        <span className="admin-detail-handle">{user.username}</span>
                        <span className={`admin-detail-status ${USER_STATUS[user.status].className}`}>{statusText(user)}</span>
                    </div>
                </div>
                {!isAdmin && (
                    <div className="admin-detail-actions">
                        <Button
                            className="admin-detail-action-btn"
                            onClick={() => setDialog({ kind: 'sanction' })}
                            disabled={user.status === 'baneado'}
                            variant="primary"
                        >
                            Añadir sanción
                        </Button>
                        {user.status === 'baneado' ? (
                            <Button className="admin-detail-action-btn" onClick={() => setDialog({ kind: 'unban' })} variant="outline">Desbanear</Button>
                        ) : (
                            <Button className="admin-detail-action-btn" onClick={() => setDialog({ kind: 'ban' })} variant="danger">Banear</Button>
                        )}
                    </div>
                )}
            </header>

            <div className="admin-detail-grid">
                <section>
                    <h2 className="block-title section-heading">Datos de la cuenta</h2>
                    <ul className="admin-data-list">
                        <li>Email: {user.email}</li>
                        <li>Alta: {formatDate(user.createdAt)}</li>
                        <li>Última conexión: {user.lastLogin ? formatDate(user.lastLogin) : 'nunca'}</li>
                        <li>Rol: {ROLE_LABEL[user.role]}</li>
                        <li>
                            <Rvw>RVWS</Rvw>: {user.rvws}
                        </li>
                        <li>
                            {user.reportsReceived > 0 ? (
                                <Link href={`/admin/reports?q=${encodeURIComponent(user.username)}`} className="admin-data-link">
                                    Denuncias recibidas: {user.reportsReceived}
                                    <span className="admin-chevron" aria-hidden="true">›</span>
                                </Link>
                            ) : (
                                'Denuncias recibidas: 0'
                            )}
                        </li>
                        <li>Denuncias realizadas: {user.reportsMade}</li>
                    </ul>
                </section>
                <SanctionsPanel sanctions={user.sanctionList} onRemove={(sanction) => setDialog({ kind: 'removeSanction', sanction })} />
                <HistoryPanel history={user.history} />
            </div>

            <AccountDialogs suspendDays={suspendDays} user={user} dialog={dialog} onClose={() => setDialog(null)} />

            <AdminDialog
                isOpen={ownDialog === 'role'}
                title={`Cambiar rol de ${firstName}`}
                text="Un admin puede ver y hacer todo lo de este panel."
                confirmLabel="Guardar rol"
                error={error}
                pending={pending}
                onClose={closeOwn}
                onConfirm={() => run(() => setUserRole(user.id, role), closeOwn)}
            >
                <div className="modal-field">
                    <span id="user-role-label" className="admin-dialog-label">Nuevo rol</span>
                    <Select
                        labelledBy="user-role-label"
                        options={ROLE_OPTIONS}
                        value={role}
                        onChange={(value) => setRole(value as UserRole)}
                        placeholder="Seleccionar rol"
                    />
                </div>
            </AdminDialog>

            <AdminDialog
                isOpen={ownDialog === 'delete'}
                title={`¿Eliminar la cuenta de ${firstName}?`}
                text="Se borrarán la cuenta y todas sus RVWs y comentarios. No se puede deshacer."
                confirmLabel="Eliminar cuenta"
                danger
                error={error}
                pending={pending}
                onClose={closeOwn}
                onConfirm={() => run(() => deleteUserAccount(user.id), () => router.push('/admin/users'))}
            />
        </div>
    );
}
