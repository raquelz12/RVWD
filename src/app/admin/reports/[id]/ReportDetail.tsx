'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Button from '../../../../../components/Button/Button';
import MoreMenu, { type MoreMenuItem } from '../../../../../components/MoreMenu/MoreMenu';
import Select from '../../../../../components/Select/Select';
import { formatDate } from '@/app/lib/adminFilters';
import { REASON_LABEL, REPORT_STATUS, REPORT_TO_SANCTION_REASON, TARGET_LABEL, USER_STATUS } from '@/app/lib/adminModeration';
import { DELETED_USER } from '@/app/lib/reviewCard';
import { userHref } from '@/app/lib/users';
import type { AdminReportDetail } from '@/lib/admin/reports';
import AccountDialogs, { NoteField, suspensionItems, type AccountDialog } from '../../AccountDialogs';
import { HistoryPanel, SanctionsPanel, statusText } from '../../AccountPanels';
import AdminDialog, { NotifyCheckbox } from '../../AdminDialog';
import { markReportSeen, reopenReport, resolveReport } from '../../actions';
import { useAdminAction } from '../../useAdminAction';
import '../../admin-shared.css';
import '../reports.css';
import './report.css';

const RESOLUTION_OPTIONS = [
    { value: 'aplicada', label: 'Aplicar (la denuncia es válida)' },
    { value: 'descartada', label: 'Descartar (no incumple las normas)' },
];
type Resolution = 'aplicada' | 'descartada' | '';

export default function ReportDetail({ report, suspendDays }: { report: AdminReportDetail; suspendDays: number[] }) {
    const router = useRouter();
    const { id, user, reporter, isNew, contentHref } = report;
    const [accountDialog, setAccountDialog] = useState<AccountDialog | null>(null);
    const [ownDialog, setOwnDialog] = useState<'resolve' | 'reopen' | null>(null);
    const [resolution, setResolution] = useState<Resolution>('');
    const [note, setNote] = useState('');
    const [notifyReporter, setNotifyReporter] = useState(true);
    const [notifyReported, setNotifyReported] = useState(false);
    const { run, pending, error, setError } = useAdminAction();

    // Al abrirla deja de salir como nueva en el listado. Aquí y no al preparar la página, que también se hace sin abrirla
    useEffect(() => {
        if (isNew) markReportSeen(id).catch(() => {});
    }, [id, isNew]);

    const isPending = report.status === 'en_revision';
    const name = user?.name ?? DELETED_USER;
    const canSanction = user !== null && user.role !== 'admin';

    const openOwn = (dialog: 'resolve' | 'reopen', preset: Resolution = '') => {
        setError('');
        setResolution(preset);
        setNote('');
        setNotifyReporter(true);
        setNotifyReported(false);
        setOwnDialog(dialog);
    };
    const closeOwn = () => setOwnDialog(null);

    const confirmResolve = () => {
        if (!resolution) {
            setError('Selecciona una resolución.');
            return;
        }
        if (resolution === 'aplicada' && !note.trim()) {
            setError('Añade una nota interna para aplicar la denuncia.');
            return;
        }
        run(() => resolveReport(id, { resolution, note, notifyReporter, notifyReported }), closeOwn);
    };
    const confirmReopen = () => {
        if (!note.trim()) setError('Añade una nota interna para reabrir la denuncia.');
        else run(() => reopenReport(id, note, notifyReporter), closeOwn);
    };

    const menuItems: MoreMenuItem[] = [
        ...(user ? [{ label: 'Ver perfil público', href: userHref(user.username) }] : []),
        ...(contentHref ? [{ label: report.type === 'perfil' ? 'Ver ficha del usuario' : 'Ver contenido denunciado', href: contentHref }] : []),
        ...(isPending ? [{ label: 'Descartar denuncia', onClick: () => openOwn('resolve', 'descartada') }] : []),
        ...(canSanction ? ([
            'divider',
            ...suspensionItems(user, setAccountDialog),
            user.status === 'baneado'
                ? { label: 'Desbanear usuario', onClick: () => setAccountDialog({ kind: 'unban' }) }
                : { label: 'Banear usuario', danger: true, onClick: () => setAccountDialog({ kind: 'ban' }) },
        ] as MoreMenuItem[]) : []),
    ];

    return (
        <div className="admin-detail-container">
            <div className="admin-detail-topbar">
                <Button className="back-btn" onClick={() => router.push('/admin/reports')} variant="text">Volver a denuncias</Button>
                {report.nextId && <Link href={`/admin/reports/${report.nextId}`} className="admin-next-link">Siguiente denuncia ›</Link>}
            </div>

            <header className="admin-detail-header-row">
                <div className="admin-detail-person">
                    <img src={user?.avatar ?? '/default-avatar.svg'} alt="" className="admin-detail-avatar" />
                    <div className="admin-detail-info">
                        <p className="admin-detail-eyebrow">Denuncia a</p>
                        <div className="admin-detail-name-row">
                            <h1 className="page-title">
                                {user ? <Link href={`/admin/users/${user.id}`} className="admin-detail-person-link">{name}</Link> : name}
                            </h1>
                            {menuItems.length > 0 && <MoreMenu items={menuItems} label={`Más opciones de la denuncia a ${name}`} />}
                        </div>
                        {user && (
                            <>
                                <span className="admin-detail-handle">{user.username}</span>
                                <span className={`admin-detail-status ${USER_STATUS[user.status].className}`}>{statusText(user)}</span>
                            </>
                        )}
                    </div>
                </div>
                <div className="admin-detail-actions">
                    {canSanction && (
                        <Button
                            className="admin-detail-action-btn"
                            onClick={() => setAccountDialog({ kind: 'sanction' })}
                            disabled={user.status === 'baneado'}
                            variant="primary"
                        >
                            Añadir sanción
                        </Button>
                    )}
                    {isPending ? (
                        <Button className="admin-detail-action-btn" onClick={() => openOwn('resolve')} variant="danger">Resolver denuncia</Button>
                    ) : (
                        <Button className="admin-detail-action-btn" onClick={() => openOwn('reopen')} variant="outline">Reabrir denuncia</Button>
                    )}
                </div>
            </header>

            <div className="admin-detail-grid">
                <section>
                    <h2 className="block-title section-heading">Datos de la denuncia</h2>
                    <ul className="admin-data-list">
                        <li>
                            Estado:{' '}
                            <span className={`report-status ${REPORT_STATUS[report.status].className}`}>{REPORT_STATUS[report.status].label}</span>
                        </li>
                        <li>
                            {reporter ? (
                                <Link href={`/admin/users/${reporter.id}`} className="admin-data-link">
                                    Usuario denunciante: {reporter.username}
                                    <span className="admin-chevron" aria-hidden="true">›</span>
                                </Link>
                            ) : report.automatic ? (
                                'Denuncia automática por una palabra prohibida'
                            ) : (
                                'Usuario denunciante: cuenta eliminada'
                            )}
                        </li>
                        <li>Fecha: {formatDate(report.createdAt)}</li>
                        <li>Motivo: {REASON_LABEL[report.reason]}</li>
                        <li>
                            {contentHref ? (
                                <Link href={contentHref} className="admin-data-link">
                                    Contenido: {TARGET_LABEL[report.type]}
                                    <span className="admin-chevron" aria-hidden="true">›</span>
                                </Link>
                            ) : (
                                `Contenido: ${TARGET_LABEL[report.type]} (ya no existe)`
                            )}
                        </li>
                        {user && (
                            <li>
                                <Link href={`/admin/reports?q=${encodeURIComponent(user.username)}`} className="admin-data-link">
                                    Denuncias recibidas: {report.reportsReceived}
                                    <span className="admin-chevron" aria-hidden="true">›</span>
                                </Link>
                            </li>
                        )}
                    </ul>

                    {report.details && (
                        <div className="report-content-preview">
                            <p className="report-preview-label">Lo que cuenta quien denuncia</p>
                            <blockquote>{report.details}</blockquote>
                        </div>
                    )}
                    {report.snapshot && (
                        <div className="report-content-preview">
                            <p className="report-preview-label">
                                Cómo era al denunciarlo
                                {report.changed && <span className="content-pending-text"> · Ha cambiado desde entonces</span>}
                            </p>
                            <blockquote>{report.snapshot}</blockquote>
                        </div>
                    )}
                </section>
                {user && <SanctionsPanel sanctions={report.sanctionList} onRemove={(sanction) => setAccountDialog({ kind: 'removeSanction', sanction })} />}
                <HistoryPanel history={report.history} />
            </div>

            {user && (
                <AccountDialogs
                    suspendDays={suspendDays}
                    user={user}
                    dialog={accountDialog}
                    onClose={() => setAccountDialog(null)}
                    presetReason={REPORT_TO_SANCTION_REASON[report.reason]}
                    report={{ id, isPending }}
                />
            )}

            <AdminDialog
                isOpen={ownDialog === 'resolve'}
                title="Resolver denuncia"
                text={`Denuncia ${report.automatic ? 'automática' : `de ${reporter?.username ?? 'una cuenta eliminada'}`} a ${user?.username ?? 'una cuenta eliminada'} por ${REASON_LABEL[report.reason].toLowerCase()}.`}
                confirmLabel="Confirmar resolución"
                error={error}
                pending={pending}
                onClose={closeOwn}
                onConfirm={confirmResolve}
            >
                <div className="modal-field">
                    <span id="report-resolution-label" className="admin-dialog-label">Resolución</span>
                    <Select
                        labelledBy="report-resolution-label"
                        options={RESOLUTION_OPTIONS}
                        value={resolution}
                        onChange={(value) => {
                            setResolution(value as Resolution);
                            setError('');
                        }}
                        placeholder="Seleccionar resolución"
                    />
                </div>
                <NoteField
                    id="report-resolution-note"
                    label={`Nota interna${resolution === 'descartada' ? ' (opcional)' : ''}`}
                    value={note}
                    placeholder="Explica la decisión para el equipo de moderación..."
                    onChange={(value) => {
                        setNote(value);
                        setError('');
                    }}
                />
                {!report.automatic && <NotifyCheckbox checked={notifyReporter} onChange={setNotifyReporter} label="Avisar al denunciante del resultado." />}
                <NotifyCheckbox checked={notifyReported} onChange={setNotifyReported} label="Avisar al usuario denunciado." />
            </AdminDialog>

            <AdminDialog
                isOpen={ownDialog === 'reopen'}
                title="¿Reabrir esta denuncia?"
                text={
                    <>
                        La denuncia está <strong>{REPORT_STATUS[report.status].label.toLowerCase()}</strong> y volverá a quedar en revisión. Las
                        sanciones ya aplicadas no se quitan.
                    </>
                }
                confirmLabel="Reabrir denuncia"
                error={error}
                pending={pending}
                onClose={closeOwn}
                onConfirm={confirmReopen}
            >
                <NoteField
                    id="report-reopen-note"
                    value={note}
                    placeholder="Explica por qué se reabre para el equipo de moderación..."
                    onChange={(value) => {
                        setNote(value);
                        setError('');
                    }}
                />
                <NotifyCheckbox checked={notifyReporter} onChange={setNotifyReporter} label="Avisar al denunciante de que se vuelve a revisar." />
            </AdminDialog>
        </div>
    );
}
