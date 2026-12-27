'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Select from '../../../../../components/Select/Select';
import TextArea from '../../../../../components/TextArea/TextArea';
import Button from '../../../../../components/Button/Button';
import MoreMenu, { type MoreMenuItem } from '../../../../../components/MoreMenu/MoreMenu';
import { formatDate, timeAgo } from '@/app/lib/adminFilters';
import { MAX_SANCTIONS } from '@/app/lib/adminModeration';
import {
    INBOX_NOTE_MAX, INBOX_REPLY_MAX, STATUSES, TYPE_LABEL, categoryLabel, greetingFor, statusAfterReply,
    statusClass, statusLabel, type InboxStatus, type ReplySettings,
} from '@/app/lib/inbox';
import type { InboxDetail as Detail } from '@/lib/admin/inbox';
import { refreshAdminBadges } from '@/lib/useAdminBadges';
import { useAdminAction } from '../../useAdminAction';
import { addInboxNote, replyToInbox, setInboxRead, setInboxStatus } from '../actions';
import '../../admin-shared.css';
import './inbox-detail.css';

const REPLY_BOX_ID = 'inbox-reply-text';
const REPLY_TITLE_ID = 'inbox-reply-title';

// Baja al cuadro de respuesta y deja el cursor al final del texto
const focusReply = () => {
    const box = document.getElementById(REPLY_BOX_ID) as HTMLTextAreaElement | null;
    if (!box) return;
    box.scrollIntoView({ behavior: 'smooth', block: 'center' });
    box.focus({ preventScroll: true });
    box.setSelectionRange(box.value.length, box.value.length);
};

function BackToInbox({ href, nextUnreadId }: { href: string; nextUnreadId?: string }) {
    const router = useRouter();
    return (
        <div className="admin-detail-topbar">
            <Button className="back-btn" onClick={() => router.push(href)} variant="text">
                Volver a la bandeja
            </Button>
            {nextUnreadId && (
                <Link href={`/admin/inbox/${nextUnreadId}`} className="admin-next-link">
                    Siguiente sin leer ›
                </Link>
            )}
        </div>
    );
}

export default function InboxDetail({ message, replySettings }: { message: Detail; replySettings: ReplySettings }) {
    const router = useRouter();
    // Uno por zona: cada error sale donde se ha pulsado
    const changes = useAdminAction();
    const reply = useAdminAction();
    const note = useAdminAction();
    const { id, type, user, replies, activity } = message;

    const backHref = `/admin/inbox?tab=${type}`;
    const displayName = message.name ?? user?.username ?? message.email;
    const subline = message.name ? (user ? user.username : message.email) : user ? message.email : null;
    const statusOptions = STATUSES[type];
    const templates = replySettings.templates.filter((template) => template.type === type);

    // Al abrirlo queda leído. Aquí y no al preparar la página, que también se hace sin abrirla
    useEffect(() => {
        setInboxRead([id], true).then(refreshAdminBadges).catch(() => {});
    }, [id]);

    // Respuesta
    const greeting = greetingFor(message.name);
    const emptyReply = `${greeting}\n\n`;
    const [replyText, setReplyText] = useState(emptyReply);
    const [replyTemplate, setReplyTemplate] = useState('');
    // Hasta que se elige otro, el que toca según el estado de ahora
    const [chosenStatus, setChosenStatus] = useState<InboxStatus | null>(null);
    const replyStatus = chosenStatus ?? statusAfterReply(type, message.status);

    // Notas internas
    const [noteText, setNoteText] = useState('');

    // Aviso
    const [toast, setToast] = useState('');

    useEffect(() => {
        if (!toast) return;
        const timer = setTimeout(() => setToast(''), 2200);
        return () => clearTimeout(timer);
    }, [toast]);

    // "Responder" desde el listado llega con #reply
    useEffect(() => {
        if (window.location.hash === '#reply') focusReply();
    }, []);

    const changeStatus = (status: InboxStatus) => {
        if (status !== message.status) changes.run(() => setInboxStatus([id], status), () => setChosenStatus(null));
    };

    const applyTemplate = (value: string) => {
        const template = templates.find((t) => t.id === value);
        if (!template) return;
        setReplyTemplate(value);
        setReplyText(`${greeting}\n\n${template.text}`);
        reply.setError('');
    };

    const handleSendReply = () => {
        if (replyText.trim() === greeting.trim() || !replyText.trim()) {
            reply.setError('Escribe la respuesta antes de enviarla.');
            return;
        }
        reply.run(() => replyToInbox(id, replyText, replyStatus), () => {
            setReplyText(emptyReply);
            setReplyTemplate('');
            setChosenStatus(null);
            setToast('Respuesta enviada');
        });
    };

    const handleAddNote = () => {
        if (noteText.trim()) note.run(() => addInboxNote(id, noteText), () => setNoteText(''));
    };

    // Como en el correo: marcar como no leído te devuelve a la bandeja
    const handleMarkUnread = () => changes.run(() => setInboxRead([id], false), () => router.push(backHref));

    const copyEmail = async () => {
        try {
            await navigator.clipboard.writeText(message.email);
            setToast('Email copiado');
        } catch {
            setToast('No se ha podido copiar');
        }
    };

    const menuItems: MoreMenuItem[] = [
        { label: 'Marcar como no leído', onClick: handleMarkUnread },
        ...(user ? [{ label: 'Ver usuario', href: `/admin/users/${user.id}` }] : []),
        { label: 'Ver otros mensajes suyos', href: `/admin/inbox?estado=todos&q=${encodeURIComponent(message.email)}` },
        'divider',
        { label: 'Copiar email', onClick: copyEmail },
    ];

    return (
        <div className="admin-detail-container">
            <BackToInbox href={backHref} nextUnreadId={message.nextUnreadId ?? undefined} />

            <header className="admin-detail-header-row">
                <div className="admin-detail-person">
                    {user ? (
                        <img src={user.avatar} alt="" className="admin-detail-avatar" />
                    ) : (
                        <span className="admin-detail-avatar inbox-detail-initial" aria-hidden="true">
                            {displayName.replace('@', '').charAt(0).toUpperCase()}
                        </span>
                    )}
                    <div className="admin-detail-info">
                        <p className="admin-detail-eyebrow">{type === 'contacto' ? 'Mensaje de' : 'Sugerencia de'}</p>
                        <div className="admin-detail-name-row">
                            <h1 className="page-title">
                                {user ? (
                                    <Link href={`/admin/users/${user.id}`} className="admin-detail-person-link">
                                        {displayName}
                                    </Link>
                                ) : (
                                    displayName
                                )}
                            </h1>
                            <MoreMenu items={menuItems} label={`Más opciones del mensaje de ${displayName}`} />
                        </div>
                        {subline && <span className="admin-detail-handle">{subline}</span>}
                        <span className={`admin-detail-status inbox-status ${statusClass(message.status)}`}>
                            {statusLabel(type, message.status)}
                        </span>
                    </div>
                </div>
                <div className="admin-detail-actions inbox-detail-actions">
                    <Select
                        className="inbox-status-select"
                        ariaLabel="Cambiar estado del mensaje"
                        options={statusOptions}
                        value={message.status}
                        onChange={(val) => changeStatus(val as InboxStatus)}
                        placeholder="Cambiar estado"
                    />
                    <Button className="admin-detail-action-btn" onClick={focusReply} variant="primary">
                        Responder
                    </Button>
                </div>
            </header>
            {changes.error && <p className="admin-dialog-error" role="alert">{changes.error}</p>}

            <div className="admin-detail-grid inbox-detail-grid">
                {/* conversación */}
                <section className="inbox-thread">
                    <h2 className="block-title section-heading">Conversación</h2>

                    <article className="inbox-msg">
                        <header className="inbox-msg-head">
                            <span className="inbox-msg-author">{displayName}</span>
                            <span className="inbox-msg-meta">
                                {formatDate(message.createdAt)} · {categoryLabel(type, message.category)}
                            </span>
                        </header>
                        <p className="inbox-msg-text">{message.message}</p>
                    </article>

                    {replies.map((r) => (
                        <article key={r.id} className="inbox-msg is-reply">
                            <header className="inbox-msg-head">
                                <span className="inbox-msg-author">
                                    {r.admin}
                                    <span className="inbox-msg-badge">Equipo RVWD</span>
                                </span>
                                <span className="inbox-msg-meta">{timeAgo(r.daysAgo)}</span>
                            </header>
                            <p className="inbox-msg-text">{r.text}</p>
                        </article>
                    ))}

                    <div className="inbox-reply" id="reply">
                        <div className="inbox-reply-head">
                            <h3 id={REPLY_TITLE_ID}>Responder a {message.email}</h3>
                            {templates.length > 0 && (
                                <Select
                                    className="inbox-template-select"
                                    ariaLabel="Usar plantilla"
                                    options={templates.map((template) => ({ value: template.id, label: template.label }))}
                                    value={replyTemplate}
                                    onChange={applyTemplate}
                                    placeholder="Usar plantilla"
                                />
                            )}
                        </div>
                        <TextArea
                            id={REPLY_BOX_ID}
                            aria-labelledby={REPLY_TITLE_ID}
                            aria-invalid={reply.error ? true : undefined}
                            maxLength={INBOX_REPLY_MAX}
                            value={replyText}
                            onChange={(e) => {
                                setReplyText(e.target.value);
                                reply.setError('');
                            }}
                            rows={7}
                            placeholder="Escribe tu respuesta..."
                        />
                        <p className="inbox-reply-signature">
                            Se añadirá la firma: <span>{replySettings.signature.replaceAll('\n', ' · ')}</span>
                        </p>
                        <div className="inbox-reply-footer">
                            <div className="inbox-reply-status">
                                <span id="inbox-reply-status-label">Al enviar, cambiar estado a</span>
                                <Select
                                    labelledBy="inbox-reply-status-label"
                                    options={statusOptions}
                                    value={replyStatus}
                                    onChange={(val) => setChosenStatus(val as InboxStatus)}
                                    placeholder="Estado"
                                />
                            </div>
                            <Button variant="primary" className="inbox-reply-send" onClick={handleSendReply} disabled={reply.pending}>
                                {reply.pending ? 'Enviando…' : 'Enviar respuesta'}
                            </Button>
                        </div>
                        {reply.error && <p className="modal-error-text" role="alert">{reply.error}</p>}
                    </div>
                </section>

                {/* datos y actividad */}
                <div className="inbox-detail-side">
                    <section>
                        <h2 className="block-title section-heading">Datos</h2>
                        <ul className="admin-data-list">
                            <li>Tipo: {TYPE_LABEL[type]}</li>
                            <li>
                                {type === 'contacto' ? 'Motivo' : 'Categoría'}: {categoryLabel(type, message.category)}
                            </li>
                            <li>Recibido: {formatDate(message.createdAt)}</li>
                            <li className="inbox-data-email">Email: {message.email}</li>
                            {user ? (
                                <>
                                    <li>
                                        <Link href={`/admin/users/${user.id}`} className="admin-data-link">
                                            Usuario: {user.username}
                                            <span className="admin-chevron" aria-hidden="true">›</span>
                                        </Link>
                                    </li>
                                    <li>
                                        Sanciones: {Math.min(user.sanctions, MAX_SANCTIONS)}/{MAX_SANCTIONS}
                                    </li>
                                </>
                            ) : (
                                <li className="inbox-data-muted">Escribió sin iniciar sesión</li>
                            )}
                        </ul>
                    </section>

                    <section>
                        <h2 className="block-title section-heading">Notas e historial</h2>
                        <div className="inbox-note-form">
                            <TextArea
                                aria-label="Nota interna"
                                maxLength={INBOX_NOTE_MAX}
                                value={noteText}
                                onChange={(e) => setNoteText(e.target.value)}
                                rows={2}
                                placeholder="Añade una nota interna (solo la ve el equipo)..."
                            />
                            <Button variant="outline" className="inbox-note-btn" onClick={handleAddNote} disabled={note.pending || !noteText.trim()}>
                                Añadir nota
                            </Button>
                            {note.error && <p className="modal-error-text" role="alert">{note.error}</p>}
                        </div>
                        {activity.length === 0 ? (
                            <p className="empty-sanctions">Todavía no hay notas ni cambios.</p>
                        ) : (
                            <ul className="sanctions-list inbox-activity-list">
                                {activity.map((a) => (
                                    <li key={a.id} className={`sanction-info inbox-activity ${a.kind === 'nota' ? 'is-note' : 'is-event'}`}>
                                        <span className="sanction-time">
                                            {timeAgo(a.daysAgo)} · {a.admin}
                                        </span>
                                        {a.kind === 'nota' ? (
                                            <span className="inbox-activity-note">{a.text}</span>
                                        ) : (
                                            <span className="sanction-reason inbox-activity-event">{a.text}</span>
                                        )}
                                    </li>
                                ))}
                            </ul>
                        )}
                    </section>
                </div>
            </div>

            {/* Siempre en el DOM: los lectores de pantalla solo anuncian cambios en una región que ya existía */}
            <div role="status">{toast && <div className="admin-toast">{toast}</div>}</div>
        </div>
    );
}
