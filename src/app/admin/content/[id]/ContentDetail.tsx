'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Button from '../../../../../components/Button/Button';
import MoreMenu, { type MoreMenuItem } from '../../../../../components/MoreMenu/MoreMenu';
import Score from '../../../../../components/Score/Score';
import { formatDate, timeAgo } from '@/app/lib/adminFilters';
import {
    CONTENT_STATUS, MAX_SANCTIONS, REASON_LABEL, REPORT_STATUS, REPORT_TO_SANCTION_REASON, USER_STATUS, type ReportStatus,
} from '@/app/lib/adminModeration';
import { DELETED_USER } from '@/app/lib/reviewCard';
import type { AdminContentDetail } from '@/lib/admin/content';
import AccountDialogs, { type AccountDialog } from '../../AccountDialogs';
import { HistoryPanel, statusText } from '../../AccountPanels';
import { restoreContent } from '../../actions';
import { useAdminAction } from '../../useAdminAction';
import ModerateContentModal, { type ModerationAction } from '../ModerateContentModal';
import '../../admin-shared.css';
import '../content.css';
import './content-detail.css';

const REPORT_CLASS: Record<ReportStatus, string> = { en_revision: 'is-pending', aplicada: 'is-applied', descartada: 'is-dismissed' };

const contentHref = (id: string) => `/admin/content/${encodeURIComponent(id)}`;

export default function ContentDetail({ content, suspendDays }: { content: AdminContentDetail; suspendDays: number[] }) {
    const router = useRouter();
    const { id, type, status, author, review, replyTo, reportList, pendingReports } = content;
    const [accountDialog, setAccountDialog] = useState<AccountDialog | null>(null);
    const [moderation, setModeration] = useState<ModerationAction | null>(null);
    const { run, pending, error } = useAdminAction();

    const isRVW = type === 'rvw';
    const name = author?.name ?? DELETED_USER;
    const canSanction = author !== null && author.role !== 'admin';
    const reportsHref = `/admin/reports?content=${encodeURIComponent(id)}`;
    // Mostrar y Restaurar deshacen una acción, así que se aplican sin confirmar
    const restore = () => run(() => restoreContent(type, id));

    // Lo último que lo dejó como está (textos de ACTION_TEXT en ../../actions.ts)
    const statusEntry = status === 'publicada' || content.deletedByAuthor
        ? undefined
        : content.history.find((entry) => (status === 'oculta' ? / ocultad[ao]$/ : / eliminad[ao]$/).test(entry.action));

    const menuItems: MoreMenuItem[] = [
        ...(content.publicHref ? [{ label: 'Ver en la web', href: content.publicHref }] : []),
        ...(author ? [{ label: 'Ver autor', href: `/admin/users/${author.id}` }] : []),
        ...(content.reports > 0 ? [{ label: `Ver denuncias (${content.reports})`, href: reportsHref }] : []),
        ...(content.publicHref ? (['divider', { label: 'Copiar enlace', copyPath: content.publicHref }] as MoreMenuItem[]) : []),
    ];

    return (
        <div className="admin-detail-container">
            <div className="admin-detail-topbar">
                <Button className="back-btn" onClick={() => router.push('/admin/content')} variant="text">Volver a contenido</Button>
                {content.nextPendingId && (
                    <Link href={contentHref(content.nextPendingId)} className="admin-next-link">
                        Siguiente<span className="content-next-long"> con denuncias pendientes</span> ›
                    </Link>
                )}
            </div>

            {status !== 'publicada' && (
                <div className={`content-status-banner ${CONTENT_STATUS[status].className}`} role="status">
                    <strong>
                        {CONTENT_STATUS[status].label}
                        {content.deletedByAuthor ? ' por su autor' : statusEntry ? ` por ${statusEntry.admin === 'Tú' ? 'ti' : statusEntry.admin}` : ''}
                    </strong>
                    {statusEntry && ` · ${timeAgo(statusEntry.daysAgo).toLowerCase()}`}
                    {statusEntry?.note && <span className="content-status-banner-note">Nota: {statusEntry.note}</span>}
                </div>
            )}

            <header className="admin-detail-header-row">
                <div className="admin-detail-person">
                    <img src={author?.avatar ?? '/default-avatar.svg'} alt="" className="admin-detail-avatar" />
                    <div className="admin-detail-info">
                        <p className="admin-detail-eyebrow">{isRVW ? 'RVW de' : 'Comentario de'}</p>
                        <div className="admin-detail-name-row">
                            <h1 className="page-title">
                                {author ? <Link href={`/admin/users/${author.id}`} className="admin-detail-person-link">{name}</Link> : name}
                            </h1>
                            {menuItems.length > 0 && <MoreMenu items={menuItems} label={`Más opciones de ${isRVW ? 'la RVW' : 'el comentario'} de ${name}`} />}
                        </div>
                        {author && <span className="admin-detail-handle">{author.username}</span>}
                        <span className={`admin-detail-status content-status ${CONTENT_STATUS[status].className}`}>{CONTENT_STATUS[status].label}</span>
                        {author && author.status !== 'activo' && (
                            <span className={`admin-detail-user-status ${USER_STATUS[author.status].className}`}>Autor: {statusText(author).toLowerCase()}</span>
                        )}
                    </div>
                </div>
                <div className="admin-detail-actions content-detail-actions">
                    {canSanction && (
                        <Button
                            className="admin-detail-action-btn content-sanction-btn"
                            onClick={() => setAccountDialog({ kind: 'sanction' })}
                            disabled={author.status === 'baneado'}
                            variant="primary"
                        >
                            Añadir sanción al autor
                        </Button>
                    )}
                    {status === 'publicada' && (
                        <Button className="admin-detail-action-btn" onClick={() => setModeration('oculta')} variant="outline">Ocultar</Button>
                    )}
                    {status !== 'publicada' && !content.deletedByAuthor && (
                        <Button className="admin-detail-action-btn" onClick={restore} disabled={pending} variant="outline">
                            {status === 'oculta' ? 'Mostrar' : 'Restaurar'}
                        </Button>
                    )}
                    {status !== 'eliminada' && (
                        <Button className="admin-detail-action-btn" onClick={() => setModeration('eliminada')} variant="danger">Eliminar</Button>
                    )}
                </div>
            </header>
            {error && <p className="admin-dialog-error" role="alert">{error}</p>}

            <div className="admin-detail-grid content-detail-grid">
                <div className="content-detail-main">
                    <section>
                        <h2 className="block-title section-heading">Contenido</h2>
                        <article className="content-detail-card">
                            <Link href={content.subjectHref} className="content-subject">
                                <img src={content.subjectImage} alt="" className="content-subject-cover" />
                                <span className="content-subject-text">
                                    <span className="content-subject-name">{content.subject}</span>
                                    <span className="content-subject-meta">{[content.subjectKind, content.subjectArtist].filter(Boolean).join(' · ')}</span>
                                </span>
                                <span className="admin-chevron" aria-hidden="true">›</span>
                            </Link>

                            {isRVW ? (
                                <>
                                    <div className="content-rvw-head">
                                        <h3 className="content-rvw-title">{content.title}</h3>
                                        {content.score !== null && <Score score={content.score} variant="red" input={false} />}
                                    </div>
                                    <p className="content-full-text">{content.text}</p>
                                </>
                            ) : (
                                <>
                                    {review && (
                                        <Link href={contentHref(review.id)} className="content-context">
                                            <span className="content-context-label">En la RVW de {review.author}</span>
                                            «{review.excerpt}»
                                        </Link>
                                    )}
                                    {replyTo && (
                                        <div className="content-context">
                                            <span className="content-context-label">Respondiendo a {replyTo.author}</span>
                                            «{replyTo.text}»
                                        </div>
                                    )}
                                    <blockquote className="content-comment">{content.text}</blockquote>
                                </>
                            )}
                        </article>
                    </section>

                    <section>
                        <h2 className="block-title section-heading">Datos</h2>
                        <ul className="admin-data-list">
                            <li>
                                Fecha de publicación: {formatDate(content.createdAt)}
                                {content.edited && <span className="content-edited"> · editado</span>}
                            </li>
                            <li>Favs: {content.favs}</li>
                            {isRVW && (
                                <li>
                                    {content.commentsCount > 0 ? (
                                        <Link href={`/admin/content?review=${encodeURIComponent(id)}`} className="admin-data-link">
                                            Comentarios: {content.commentsCount}
                                            <span className="admin-chevron" aria-hidden="true">›</span>
                                        </Link>
                                    ) : (
                                        'Comentarios: 0'
                                    )}
                                </li>
                            )}
                            <li>
                                {content.reports > 0 ? (
                                    <Link href={reportsHref} className="admin-data-link">
                                        Denuncias: {content.reports}
                                        {pendingReports > 0 && <span className="content-pending-text"> ({pendingReports} pendientes)</span>}
                                        <span className="admin-chevron" aria-hidden="true">›</span>
                                    </Link>
                                ) : (
                                    'Denuncias: 0'
                                )}
                            </li>
                            {author && (
                                <li>
                                    <Link href={`/admin/users/${author.id}`} className="admin-data-link">
                                        Sanciones del autor: {Math.min(author.sanctions, MAX_SANCTIONS)}/{MAX_SANCTIONS}
                                        <span className="admin-chevron" aria-hidden="true">›</span>
                                    </Link>
                                </li>
                            )}
                            <li>ID: {id}</li>
                        </ul>
                    </section>
                </div>

                <div className="content-detail-side">
                    <section>
                        <div className="sanctions-header">
                            <h2 className="block-title section-heading">Denuncias</h2>
                            {pendingReports > 0 && (
                                <span className="content-pending-text content-pending-counter">
                                    <span className="pending-dot" aria-hidden="true" />
                                    {pendingReports} {pendingReports === 1 ? 'pendiente' : 'pendientes'}
                                </span>
                            )}
                        </div>
                        {reportList.length === 0 ? (
                            <p className="empty-sanctions">Este contenido no tiene denuncias.</p>
                        ) : (
                            <ul className="content-reports-list">
                                {reportList.map((r) => (
                                    <li key={r.id}>
                                        <Link href={`/admin/reports/${r.id}`} className="content-report-row">
                                            <span className="content-report-main">
                                                <span className="content-report-reason">{REASON_LABEL[r.reason]}</span>
                                                <span className="content-report-meta">{r.reporter} · {formatDate(r.createdAt)}</span>
                                            </span>
                                            <span className={`content-report-status ${REPORT_CLASS[r.status]}`}>
                                                {r.status === 'en_revision' && <span className="pending-dot" aria-hidden="true" />}
                                                {REPORT_STATUS[r.status].label}
                                            </span>
                                            <span className="admin-chevron" aria-hidden="true">›</span>
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        )}
                        {content.reports > reportList.length && (
                            <Link href={reportsHref} className="admin-data-link content-see-all">
                                Ver todas ({content.reports})
                                <span className="admin-chevron" aria-hidden="true">›</span>
                            </Link>
                        )}
                    </section>
                    <HistoryPanel history={content.history} />
                </div>
            </div>

            {moderation && <ModerateContentModal action={moderation} item={content} onClose={() => setModeration(null)} />}
            {author && (
                <AccountDialogs
                    suspendDays={suspendDays}
                    user={author}
                    dialog={accountDialog}
                    onClose={() => setAccountDialog(null)}
                    // La denuncia pendiente más reciente va la primera
                    presetReason={reportList[0]?.status === 'en_revision' ? REPORT_TO_SANCTION_REASON[reportList[0].reason] : undefined}
                    content={{ type, id, pendingReports }}
                />
            )}
        </div>
    );
}
