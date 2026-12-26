'use client';

import Link from 'next/link';
import Button from '../../../components/Button/Button';
import { formatDate, timeAgo } from '@/app/lib/adminFilters';
import { MAX_SANCTIONS, USER_STATUS, type AdminPerson, type ModerationEntry, type UserSanction } from '@/app/lib/adminModeration';
import SanctionDots from './SanctionDots';

/** "Suspendido hasta el 12/01/2027" */
export const statusText = ({ status, suspendedUntil }: AdminPerson) =>
    `${USER_STATUS[status].label}${suspendedUntil ? ` hasta el ${formatDate(suspendedUntil)}` : ''}`;

/** Sanciones activas de una persona. Las fichas de usuario y de denuncia */
export function SanctionsPanel({ sanctions, onRemove }: { sanctions: UserSanction[]; onRemove: (sanction: UserSanction) => void }) {
    return (
        <section>
            <div className="sanctions-header">
                <h2 className="block-title section-heading">Sanciones</h2>
                <SanctionDots count={sanctions.length} className="sanctions-counter" />
            </div>
            {sanctions.length === 0 ? (
                <p className="empty-sanctions">Este usuario no tiene sanciones activas.</p>
            ) : (
                <ul className="sanctions-list">
                    {sanctions.map((s) => (
                        <li key={s.id} className="sanction-row">
                            <div className="sanction-info">
                                <span className="sanction-time">
                                    {timeAgo(s.daysAgo)} · Caduca en {s.expiresIn} {s.expiresIn === 1 ? 'día' : 'días'}
                                </span>
                                <span className="sanction-reason">{s.reason}</span>
                                <span className="sanction-type">{s.type}</span>
                                {s.internalNote && <span className="sanction-note">Nota: {s.internalNote}</span>}
                            </div>
                            <div className="sanction-actions">
                                {s.contentId && (
                                    <Link href={`/admin/content/${encodeURIComponent(s.contentId)}`} className="sanction-link">Ver contenido</Link>
                                )}
                                <Button className="sanction-btn" onClick={() => onRemove(s)}>Quitar sanción</Button>
                            </div>
                        </li>
                    ))}
                </ul>
            )}
            <p className="sanctions-footnote">Al llegar a {MAX_SANCTIONS} sanciones se banea la cuenta.</p>
        </section>
    );
}

export function HistoryPanel({ history }: { history: ModerationEntry[] }) {
    return (
        <section>
            <h2 className="block-title section-heading">Historial de moderación</h2>
            {history.length === 0 ? (
                <p className="empty-sanctions">Todavía no hay acciones de moderación.</p>
            ) : (
                <ul className="sanctions-list admin-history-list">
                    {history.map((entry) => (
                        <li key={entry.id} className="sanction-info">
                            <span className="sanction-time">{timeAgo(entry.daysAgo)} · {entry.admin}</span>
                            <span className="sanction-reason">{entry.action}</span>
                            {entry.note && <span className="sanction-note">Nota: {entry.note}</span>}
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}
