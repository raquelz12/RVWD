'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { authClient, refreshCurrentUser, tryAuth } from '@/lib/auth-client';
import { requestEmailChange } from '@/lib/requestEmailChange';
import { tryAction, type ActionResult } from '@/lib/tryAction';
import { useLogout } from '@/lib/useLogout';
import { NAME_MAX_LENGTH } from '@/app/lib/accountRules';
import { authErrorMessage } from '@/app/lib/authErrors';
import { timeAgo } from '@/app/lib/adminFilters';
import { newPasswordError, PASSWORD_MIN_LENGTH } from '@/app/lib/passwordReset';
import Button from '../../../../components/Button/Button';
import Input from '../../../../components/Input/Input';
import type { ReplySettings } from '@/app/lib/inbox';
import type { AdminPrefs } from '@/app/lib/adminPrefs';
import type { LegalDoc } from '@/app/lib/legalDocs';
import type { ModerationRules } from '@/app/lib/moderationRules';
import type { NewsItem } from '@/app/lib/news';
import type { SiteSettings } from '@/app/lib/siteSettings';
import { saveName } from '../../settings/actions';
import OptionRow from '../../settings/OptionRow';
import SettingsShell from '../../settings/SettingsShell';
import AdminDialog from '../AdminDialog';
import { closeOtherSessions } from './actions';
import InboxSection from './InboxSection';
import LegalSettings from './LegalSettings';
import ModerationSection from './ModerationSection';
import NewsSection from './NewsSection';
import NotificationsSection from './NotificationsSection';
import SiteSection from './SiteSection';
import '../../settings/settings.css';
import '../admin-shared.css';
import './admin-settings.css';

type SectionId = 'account' | 'notifications' | 'moderation' | 'inbox' | 'site' | 'news' | 'legal' | 'session';

const SECTIONS: { id: SectionId; title: string; desc: string; icon: string }[] = [
    { id: 'account', title: 'Cuenta', desc: 'Nombre · Email · Seguridad', icon: '/user-regular-full.svg' },
    { id: 'notifications', title: 'Notificaciones', desc: 'Campana · Email · Resumen diario', icon: '/bell-regular-full.svg' },
    { id: 'moderation', title: 'Moderación', desc: 'Sanciones · Suspensiones · Palabras', icon: '/flag-regular-full.svg' },
    { id: 'inbox', title: 'Bandeja', desc: 'Plantillas · Firma', icon: '/inbox-regular-full.svg' },
    { id: 'site', title: 'Web', desc: 'Mantenimiento · Registro · Aviso', icon: '/house-regular-full.svg' },
    { id: 'news', title: 'Novedades', desc: 'Lo nuevo de la web', icon: '/fire-solid-full.svg' },
    { id: 'legal', title: 'Textos legales', desc: 'Aviso legal · Privacidad · Normas', icon: '/newspaper-solid-full.svg' },
    { id: 'session', title: 'Sesión', desc: 'Cerrar sesión', icon: '/arrow-right-from-bracket-solid-full.svg' },
];

// Cada sección avisa con un toast al guardar
type Notify = (message: string) => void;

interface AdminUser {
    name: string;
    email: string;
    /** Día del último cambio de contraseña, o null si no tiene */
    passwordChangedOn: string | null;
}

export interface AdminSession {
    id: string;
    /** "Chrome en Windows" */
    device: string;
    /** Días desde la última vez */
    daysAgo: number;
    current: boolean;
}

interface AdminSettingsProps {
    user: AdminUser;
    sessions: AdminSession[];
    prefs: AdminPrefs;
    rules: ModerationRules;
    replies: ReplySettings;
    site: SiteSettings;
    news: NewsItem[];
    legalDocs: (LegalDoc & { updatedOn: string })[];
}

export default function AdminSettingsView({ user, sessions, prefs, rules, replies, site, news, legalDocs }: AdminSettingsProps) {
    const [toast, setToast] = useState('');

    useEffect(() => {
        if (!toast) return;
        const timer = setTimeout(() => setToast(''), 2200);
        return () => clearTimeout(timer);
    }, [toast]);

    const content: Record<SectionId, ReactNode> = {
        account: <AccountSection user={user} sessions={sessions} notify={setToast} />,
        notifications: <NotificationsSection prefs={prefs} notify={setToast} />,
        moderation: <ModerationSection rules={rules} notify={setToast} />,
        inbox: <InboxSection replies={replies} notify={setToast} />,
        site: <SiteSection settings={site} notify={setToast} />,
        news: <NewsSection news={news} notify={setToast} />,
        legal: <LegalSettings docs={legalDocs} notify={setToast} />,
        session: <SessionSection />,
    };

    return (
        <SettingsShell sections={SECTIONS.map((s) => ({ ...s, content: content[s.id] }))}>
            {/* Siempre en el DOM: los lectores de pantalla solo anuncian cambios en una región que ya existía */}
            <div role="status">{toast && <div className="admin-toast">{toast}</div>}</div>
        </SettingsShell>
    );
}

/* =========================================
   CUENTA
   ========================================= */

type AccountModal = 'name' | 'email' | 'password' | 'sessions' | null;

const PASSWORD_FIELDS = [
    { field: 'current', label: 'Contraseña actual', autoComplete: 'current-password' },
    { field: 'next', label: 'Nueva contraseña', autoComplete: 'new-password' },
    { field: 'repeat', label: 'Repite la nueva contraseña', autoComplete: 'new-password' },
] as const;

function AccountSection({ user, sessions, notify }: { user: AdminUser; sessions: AdminSession[]; notify: Notify }) {
    const router = useRouter();
    const { name, email, passwordChangedOn } = user;
    /** Email nuevo que falta por confirmar */
    const [pendingEmail, setPendingEmail] = useState('');

    const [modal, setModal] = useState<AccountModal>(null);
    const [draft, setDraft] = useState('');
    const [passwords, setPasswords] = useState({ current: '', next: '', repeat: '' });
    const [error, setError] = useState('');
    const [passwordField, setPasswordField] = useState<keyof typeof passwords | null>(null);
    const [pending, setPending] = useState(false);

    const open = (m: AccountModal, initial = '') => {
        setModal(m);
        setDraft(initial);
        setPasswords({ current: '', next: '', repeat: '' });
        setError('');
    };
    const close = () => setModal(null);

    /** Guarda lo del modal abierto: con error se queda abierto y lo enseña */
    const submit = async (save: () => Promise<ActionResult>, onSaved: () => void) => {
        if (pending) return;
        setPending(true);
        const result = await save();
        setPending(false);
        if (result.error) {
            setError(result.error);
            return;
        }
        close();
        onSaved();
    };

    const submitName = () => {
        const value = draft.trim();
        if (!value) return setError('El nombre no puede estar vacío.');
        submit(() => tryAction(saveName(value)), () => {
            refreshCurrentUser();
            notify('Nombre guardado');
        });
    };

    const submitEmail = () => {
        const value = draft.trim().toLowerCase();
        submit(() => requestEmailChange(value, email), () => {
            setPendingEmail(value);
            notify('Te hemos enviado un enlace al email nuevo');
        });
    };

    const submitPassword = () => {
        const fail = (field: keyof typeof passwords, message: string) => {
            setPasswordField(field);
            return { error: message };
        };
        submit(async () => {
            if (!passwords.current) return fail('current', 'Escribe tu contraseña actual.');
            const problem = newPasswordError(passwords.next, passwords.repeat);
            if (problem) return fail(passwords.next.length < PASSWORD_MIN_LENGTH ? 'next' : 'repeat', problem);
            const { error: failed } = await tryAuth(authClient.changePassword({
                currentPassword: passwords.current,
                newPassword: passwords.next,
                // Los demás dispositivos tendrán que volver a entrar
                revokeOtherSessions: true,
            }));
            if (!failed) return {};
            if (failed.code === 'INVALID_PASSWORD') return fail('current', authErrorMessage(failed));
            setPasswordField(null);
            return { error: authErrorMessage(failed) };
        }, () => {
            router.refresh();
            notify('Contraseña cambiada');
        });
    };

    const closeSessions = () => submit(() => tryAction(closeOtherSessions()), () => notify('Se han cerrado las demás sesiones'));

    return (
        <>
            <OptionRow label="Nombre" value={name} description="Es el que ve el equipo en notas e historiales." onClick={() => open('name', name)} />
            <OptionRow
                label="Email"
                value={email}
                description={
                    pendingEmail && pendingEmail !== email
                        ? `Abre el enlace que hemos enviado a ${pendingEmail}. Hasta entonces sigue valiendo el de ahora.`
                        : 'Lo usamos para avisos y para recuperar la cuenta.'
                }
                onClick={() => open('email', email)}
            />
            <OptionRow
                label="Contraseña"
                value={passwordChangedOn ? `Último cambio: ${passwordChangedOn}` : 'Entras con Google'}
                disabled={!passwordChangedOn}
                onClick={() => open('password')}
            />
            {/* TODO: activar la verificación en dos pasos */}
            <OptionRow
                label="Verificación en dos pasos"
                description="Además de la contraseña, se pide un código de tu app de autenticación."
                actionLabel="Próximamente"
                disabled
            />

            <div className="settings-block">
                <div className="settings-block-head">
                    <div>
                        <span className="settings-option-label">Sesiones abiertas</span>
                        <span className="settings-option-description">Dispositivos donde está iniciada tu cuenta de admin.</span>
                    </div>
                    {sessions.length > 1 && (
                        <Button variant="outline" className="admin-block-btn" onClick={() => open('sessions')}>
                            Cerrar las demás
                        </Button>
                    )}
                </div>
                <ul className="admin-sessions">
                    {sessions.map((s) => (
                        <li key={s.id} className="admin-session">
                            <span className="admin-session-device">
                                {s.device}
                                {s.current && <span className="admin-session-current">Este dispositivo</span>}
                            </span>
                            <span className="admin-session-meta">
                                Última actividad: {timeAgo(s.daysAgo).toLowerCase()}
                            </span>
                        </li>
                    ))}
                </ul>
            </div>

            <AdminDialog isOpen={modal === 'name'} title="Cambiar nombre" confirmLabel="Guardar" error={error} pending={pending} onClose={close} onConfirm={submitName}>
                <div className="modal-field">
                    <label htmlFor="admin-settings-name" className="admin-dialog-label">Nombre</label>
                    <Input
                        id="admin-settings-name"
                        aria-invalid={error ? true : undefined}
                        type="text"
                        autoComplete="name"
                        maxLength={NAME_MAX_LENGTH}
                        value={draft}
                        onChange={(e) => { setDraft(e.target.value); setError(''); }}
                    />
                </div>
            </AdminDialog>
            <AdminDialog
                isOpen={modal === 'email'}
                title="Cambiar email"
                text="Te enviaremos un enlace al email nuevo. Hasta que lo abras sigue valiendo el de ahora."
                confirmLabel="Guardar"
                error={error}
                pending={pending}
                onClose={close}
                onConfirm={submitEmail}
            >
                <div className="modal-field">
                    <label htmlFor="admin-settings-email" className="admin-dialog-label">Nuevo email</label>
                    <Input
                        id="admin-settings-email"
                        aria-invalid={error ? true : undefined}
                        type="email"
                        autoComplete="email"
                        value={draft}
                        onChange={(e) => { setDraft(e.target.value); setError(''); }}
                    />
                </div>
            </AdminDialog>
            <AdminDialog
                isOpen={modal === 'password'}
                title="Cambiar contraseña"
                text="Se cerrará la sesión en los demás dispositivos."
                confirmLabel="Guardar"
                error={error}
                pending={pending}
                onClose={close}
                onConfirm={submitPassword}
            >
                {PASSWORD_FIELDS.map(({ field, label, autoComplete }) => (
                    <div className="modal-field" key={field}>
                        <label htmlFor={`admin-settings-password-${field}`} className="admin-dialog-label">{label}</label>
                        <Input
                            id={`admin-settings-password-${field}`}
                            aria-invalid={error && passwordField === field ? true : undefined}
                            type="password"
                            autoComplete={autoComplete}
                            value={passwords[field]}
                            onChange={(e) => {
                                setPasswords((p) => ({ ...p, [field]: e.target.value }));
                                setError('');
                            }}
                        />
                    </div>
                ))}
            </AdminDialog>

            <AdminDialog
                isOpen={modal === 'sessions'}
                title="¿Cerrar las demás sesiones?"
                text="En los demás dispositivos habrá que volver a entrar. Este seguirá conectado."
                confirmLabel="Cerrar sesiones"
                danger
                error={error}
                pending={pending}
                onClose={close}
                onConfirm={closeSessions}
            />
        </>
    );
}

/* =========================================
   SESIÓN
   ========================================= */

function SessionSection() {
    const { logout, label } = useLogout();
    return (
        <OptionRow
            label="Cerrar sesión"
            description="Saldrás de la cuenta de admin en este dispositivo."
            actionLabel={label}
            danger
            onClick={logout}
        />
    );
}
