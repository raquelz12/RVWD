'use client';

import { useEffect, useLayoutEffect, useState, useTransition } from 'react';
import Link from 'next/link';
import Dot from '../../../components/Dot/Dot';
import Button from '../../../components/Button/Button';
import SideDrawer from '../../../components/SideDrawer/SideDrawer';
import NotificationText from '../../../components/NotificationDropdown/NotificationText';
import { formatRelativeDate } from '../lib/adminFilters';
import type { NotificationItem as Notification } from '../lib/notifications';
import { useNowMinute } from '../lib/useNowMinute';
import { userHref, type FollowRequest } from '../lib/users';
import { answerFollowRequest } from '../actions/follows';
import { tryAction } from '@/lib/tryAction';
import { seeNotifications } from '@/lib/useNotifications';
import './notifications.css';

function RelativeDate({ iso, nowMinute }: { iso: string; nowMinute: number | null }) {
    return (
        <time className="notif-date" dateTime={iso}>
            {nowMinute === null ? '' : formatRelativeDate(iso, nowMinute * 60_000)}
        </time>
    );
}

function UnreadDot({ label }: { label: string }) {
    return (
        <span className="notif-unread">
            <Dot type="filled" />
            <span className="sr-only">{label}</span>
        </span>
    );
}

function NotificationItem({ notif, nowMinute }: { notif: Notification; nowMinute: number | null }) {
    return (
        <Link href={notif.href} className="notif-item">
            <img src={notif.coverUrl ?? notif.avatarUrl} alt="" className="notif-cover" />
            <div className="notif-content-wrapper">
                <div className="notif-item-header">
                    {/* Sin portada, la foto ya sale en grande */}
                    {notif.coverUrl && <img src={notif.avatarUrl} alt="" className="notif-avatar" />}
                    <span className="notif-username">{notif.from}</span>
                    <RelativeDate iso={notif.date} nowMinute={nowMinute} />
                    {!notif.read && <UnreadDot label="No leída" />}
                </div>
                <NotificationText notif={notif} className="notif-text" />
            </div>
        </Link>
    );
}

function NotificationSection({
    id,
    title,
    notifications,
    nowMinute,
}: {
    id: string;
    title: string;
    notifications: Notification[];
    nowMinute: number | null;
}) {
    return (
        <section className="notifications-column-section" aria-labelledby={id}>
            <h2 id={id} className="section-title notifications-column-title">{title}</h2>
            <ul className="notifications-list">
                {notifications.map((notif) => (
                    <li key={notif.id}>
                        <NotificationItem notif={notif} nowMinute={nowMinute} />
                    </li>
                ))}
            </ul>
        </section>
    );
}

function FollowRequestItem({ request, nowMinute }: { request: FollowRequest; nowMinute: number | null }) {
    const { userId, username } = request;
    const [pending, startAnswering] = useTransition();
    const [error, setError] = useState('');

    const answer = (accept: boolean) => startAnswering(async () => {
        const result = await tryAction(answerFollowRequest(userId, accept));
        setError(result.error ?? '');
    });

    return (
        <li className="follow-request-item">
            <div className="notif-item-header">
                <img src={request.avatarUrl} alt="" className="notif-avatar" />
                {/* Para ver su perfil antes de aceptar */}
                <Link href={userHref(username)} className="notif-username notif-username-link">{username}</Link>
                <RelativeDate iso={request.date} nowMinute={nowMinute} />
            </div>
            <p className="follow-request-text">Ha solicitado seguirte.</p>
            <div className="follow-request-actions">
                <Button
                    type="button"
                    variant="primary"
                    className="follow-request-button"
                    aria-label={`Aceptar la solicitud de ${username}`}
                    disabled={pending}
                    onClick={() => answer(true)}
                >
                    Aceptar
                </Button>
                <Button
                    type="button"
                    variant="text"
                    className="follow-request-button"
                    aria-label={`Rechazar la solicitud de ${username}`}
                    disabled={pending}
                    onClick={() => answer(false)}
                >
                    Rechazar
                </Button>
            </div>
            {error && <p className="follow-request-text" role="alert">{error}</p>}
        </li>
    );
}

interface NotificationsViewProps {
    /** De los últimos 30 días */
    recent: Notification[];
    older: Notification[];
    requests: FollowRequest[];
    /** Para cargar más; null si están todas */
    moreHref: string | null;
}

export default function NotificationsView({ recent, older, requests, moreHref }: NotificationsViewProps) {
    const nowMinute = useNowMinute();
    const unreadIds = [...recent, ...older].filter((notif) => !notif.read).map((notif) => notif.id).join(' ');

    // Las que se enseñan se dan por leídas (y las solicitudes, que van al lado). Su punto se queda mientras se miran
    useEffect(() => {
        seeNotifications(unreadIds ? unreadIds.split(' ') : [], true);
    }, [unreadIds]);

    // Al salir se quita: Next guarda la página como estaba, y al volver atrás seguiría ahí
    const [seenIds, setSeenIds] = useState('');
    useLayoutEffect(() => () => setSeenIds(unreadIds), [unreadIds]);
    const seen = new Set(seenIds.split(' '));
    const withoutSeenDots = (items: Notification[]) => items.map((item) => (seen.has(item.id) ? { ...item, read: true } : item));

    return (
        <div className="notifications-container">
            <div className="notifications-header">
                <h1 className="page-title notifications-title">Tus notificaciones</h1>
                <p className="notifications-description">Se borrarán en 30 días una vez leídas</p>
            </div>
            <div className="notifications-columns-wrapper">
                <div className="notifications-main-column">
                    {recent.length > 0 && <NotificationSection id="notifications-recent-title" title="Últimos 30 días" notifications={withoutSeenDots(recent)} nowMinute={nowMinute} />}
                    {older.length > 0 && <NotificationSection id="notifications-older-title" title="Anteriores" notifications={withoutSeenDots(older)} nowMinute={nowMinute} />}
                    {recent.length + older.length === 0 && <p className="notifications-description">No tienes notificaciones todavía.</p>}
                    {moreHref && <Link href={moreHref} scroll={false} className="custom-button outline notifications-more">Ver más</Link>}
                </div>
                {/* Columna lateral en escritorio; hasta 1024px, cajón con botón flotante */}
                <SideDrawer title="Solicitudes de seguimiento" icon="/users-regular-full.svg" dot={requests.length > 0}>
                    {requests.length > 0 ? (
                        <ul className="notifications-list notifications-requests-list">
                            {requests.map((request) => (
                                <FollowRequestItem key={request.userId} request={request} nowMinute={nowMinute} />
                            ))}
                        </ul>
                    ) : (
                        <p className="notifications-description">No tienes solicitudes pendientes.</p>
                    )}
                </SideDrawer>
            </div>
        </div>
    );
}
