'use client';

import { useEffect, useState, type ReactNode } from 'react';
import type { NotificationPrefs } from '@/db/schema/auth';
import { authClient, refreshCurrentUser, tryAuth } from '@/lib/auth-client';
import { requestEmailChange } from '@/lib/requestEmailChange';
import { tryAction, type ActionResult } from '@/lib/tryAction';
import { useLogout } from '@/lib/useLogout';
import Toggle from '../../../components/Toggle/Toggle';
import Select from '../../../components/Select/Select';
import Input from '../../../components/Input/Input';
import Button from '../../../components/Button/Button';
import Modal from '../../../components/Modal/Modal';
import { ACCOUNT_RECOVERY_DAYS, USERNAME_COOLDOWN_DAYS, USERNAME_RULES_TEXT, isValidUsername } from '../lib/accountRules';
import { deleteAccount, saveNotification, savePrivacy, saveShowFullName, saveUsername } from './actions';
import OptionRow from './OptionRow';
import SettingsShell from './SettingsShell';
import './settings.css';


const PRIVACY_OPTIONS = [
    { value: 'publica', label: 'Pública' },
    { value: 'privada', label: 'Privada' },
];

type NotifKey = keyof NotificationPrefs;

const NOTIF_ROWS: { key: NotifKey; label: string }[] = [
    { key: 'comments', label: 'Comentarios en tus RVWs' },
    { key: 'favs', label: 'Favs en tus RVWs y comentarios' },
    { key: 'follows', label: 'Solicitudes y nuevos seguidores' },
];

type ModalId = 'username' | 'email' | 'delete';

interface SettingsUser {
    username: string;
    email: string;
    isAdmin: boolean;
    /** false si solo entra con Google */
    hasPassword: boolean;
    privacy: string;
    showFullName: boolean;
    notificationPrefs: NotificationPrefs;
    /** Desde qué día se puede volver a cambiar el usuario, o null si ya se puede */
    usernameLockedUntil: string | null;
}

export default function SettingsView({ user }: { user: SettingsUser }) {
    const { username, email, isAdmin, hasPassword, usernameLockedUntil } = user;

    // Se ven al momento y, si no se pueden guardar, vuelven a lo de antes
    const [privacy, setPrivacy] = useState(user.privacy);
    const [showFullName, setShowFullName] = useState(user.showFullName);
    const [channels, setChannels] = useState(user.notificationPrefs);
    /** Email nuevo que falta por confirmar */
    const [pendingEmail, setPendingEmail] = useState('');

    const [pending, setPending] = useState(false);
    const [modal, setModal] = useState<ModalId | null>(null);
    const [draft, setDraft] = useState('');
    /** Casilla del modal de eliminar perfil */
    const [deleteContent, setDeleteContent] = useState(false);
    const [error, setError] = useState('');
    const [toast, setToast] = useState('');

    useEffect(() => {
        if (!toast) return;
        const timer = setTimeout(() => setToast(''), 2200);
        return () => clearTimeout(timer);
    }, [toast]);

    const openModal = (id: ModalId, value = '') => {
        setModal(id);
        setDraft(value);
        setDeleteContent(false);
        setError('');
    };
    // Se vacía para no dejar escrita la contraseña
    const closeModal = () => {
        setModal(null);
        setDraft('');
    };

    /** Guarda lo del modal abierto: con error se queda abierto y lo enseña */
    const submitModal = async (save: () => Promise<ActionResult>, onSaved: () => void) => {
        if (pending) return;
        setPending(true);
        const result = await save();
        setPending(false);
        if (result.error) {
            setError(result.error);
            return;
        }
        closeModal();
        onSaved();
    };

    const submitUsername = () => {
        const value = draft.trim().replace(/^@/, '').toLowerCase();
        if (value === username) return closeModal();
        if (!isValidUsername(value)) return setError(USERNAME_RULES_TEXT);
        submitModal(() => tryAction(saveUsername(value)), () => {
            refreshCurrentUser();
            setToast('Nombre de usuario guardado');
        });
    };

    const submitEmail = () => {
        const value = draft.trim().toLowerCase();
        submitModal(() => requestEmailChange(value, email), () => {
            setPendingEmail(value);
            setToast('Te hemos enviado un enlace al email nuevo');
        });
    };

    /** Guarda una preferencia que ya se ve cambiada; si falla, `undo` la deja como estaba */
    const savePreference = async (save: Promise<ActionResult>, message: string, undo: () => void) => {
        const { error: failed } = await tryAction(save);
        if (failed) undo();
        setToast(failed ? 'No se ha podido guardar' : message);
    };

    const setChannel = (key: NotifKey, channel: 'bell' | 'email', on: boolean) => {
        const show = (value: boolean) => setChannels((prev) => ({ ...prev, [key]: { ...prev[key], [channel]: value } }));
        show(on);
        savePreference(saveNotification(key, channel, on), 'Guardado', () => show(!on));
    };

    const { logout, label: logoutLabel } = useLogout();
    const deleteProfile = () => {
        if (!draft.trim()) return setError(hasPassword ? 'Escribe tu contraseña.' : 'Escribe tu nombre de usuario.');
        submitModal(async () => {
            const result = await tryAction(deleteAccount(draft, deleteContent));
            // La sesión ya está cerrada en el servidor: esto quita la cookie
            if (!result.error) await tryAuth(authClient.signOut());
            return result;
        }, () => window.location.assign('/'));
    };

    const sections = [
        {
            id: 'account',
            title: 'Cuenta',
            desc: 'Nombre de usuario · Email · Datos',
            icon: '/user-regular-full.svg',
            content: (
                <>
                    <OptionRow
                        label="Nombre de usuario"
                        value={`@${username}`}
                        description={
                            usernameLockedUntil
                                ? `Podrás volver a cambiarlo el ${usernameLockedUntil}.`
                                : `Puedes cambiar tu nombre de usuario cada ${USERNAME_COOLDOWN_DAYS} días.`
                        }
                        disabled={!!usernameLockedUntil}
                        onClick={() => openModal('username', username)}
                    />
                    <OptionRow
                        label="Email"
                        value={email}
                        description={
                            pendingEmail && pendingEmail !== email
                                ? `Abre el enlace que hemos enviado a ${pendingEmail}. Hasta entonces sigue valiendo el de ahora.`
                                : 'Lo usamos para avisos y para recuperar tu cuenta.'
                        }
                        onClick={() => openModal('email', email)}
                    />
                    <OptionRow
                        label="Descargar mis datos"
                        description="Un archivo con lo que guardamos de ti: cuenta, perfil, RVWs, comentarios, favs, seguidores, mensajes y sesiones."
                        actionLabel="Descargar"
                        // No es una página: el navegador lo descarga y se queda aquí
                        onClick={() => window.location.assign('/api/account/export')}
                    />
                </>
            ),
        },
        {
            id: 'privacy',
            title: 'Privacidad',
            desc: 'Visibilidad · Bloqueos',
            icon: '/lock-solid-full.svg',
            content: (
                <>
                    <OptionRow
                        label="Privacidad de la cuenta"
                        description="Pública: cualquiera ve tu perfil y actividad. Privada: solo tus seguidores aprobados."
                        control={
                            <Select
                                className="settings-inline-select"
                                ariaLabel="Privacidad de la cuenta"
                                options={PRIVACY_OPTIONS}
                                value={privacy}
                                onChange={(v) => {
                                    if (v === privacy) return;
                                    setPrivacy(v);
                                    savePreference(
                                        savePrivacy(v),
                                        v === 'privada' ? 'Tu cuenta ahora es privada' : 'Tu cuenta ahora es pública',
                                        () => setPrivacy(privacy),
                                    );
                                }}
                            />
                        }
                    />
                    <OptionRow
                        label="Mostrar nombre completo"
                        description="Si lo desactivas, los demás solo verán tu nombre de usuario."
                        control={
                            <Toggle
                                checked={showFullName}
                                onChange={(on) => {
                                    setShowFullName(on);
                                    savePreference(saveShowFullName(on), 'Guardado', () => setShowFullName(!on));
                                }}
                                label="Mostrar nombre completo"
                            />
                        }
                    />
                    {/* TODO: pantalla de usuarios bloqueados */}
                    <OptionRow
                        label="Usuarios bloqueados"
                        description="No pueden ver tu perfil ni interactuar contigo."
                        actionLabel="Próximamente"
                        disabled
                    />
                </>
            ),
        },
        {
            id: 'notifications',
            title: 'Notificaciones',
            desc: 'Campana · Email',
            icon: '/bell-regular-full.svg',
            content: (
                <div className="settings-block">
                    <div className="settings-block-head">
                        <div>
                            <span className="settings-option-label">Avisos</span>
                            <span className="settings-option-description">Elige por dónde te llega cada aviso. Por email, como mucho 5 al día.</span>
                        </div>
                    </div>
                    <table className="settings-notif-table">
                        <thead>
                            <tr>
                                <th scope="col"><span className="sr-only">Aviso</span></th>
                                <th scope="col">Campana</th>
                                <th scope="col">Email</th>
                            </tr>
                        </thead>
                        <tbody>
                            {NOTIF_ROWS.map((row) => (
                                <tr key={row.key}>
                                    <th scope="row">{row.label}</th>
                                    <td>
                                        <Toggle checked={channels[row.key].bell} onChange={(on) => setChannel(row.key, 'bell', on)} label={`${row.label} en la campana`} />
                                    </td>
                                    <td>
                                        <Toggle checked={channels[row.key].email} onChange={(on) => setChannel(row.key, 'email', on)} label={`${row.label} por email`} />
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            ),
        },
        {
            id: 'help',
            title: 'Ayuda y soporte',
            desc: 'Reportes · Denuncias · Sugerencias',
            icon: '/info-solid-full.svg',
            content: (
                <>
                    <OptionRow
                        label="Reportar un problema"
                        description="Cuéntanos si algo no funciona bien en la app."
                        actionLabel="Reportar"
                        href="/contact"
                    />
                    {/* TODO: pantalla de mis denuncias */}
                    <OptionRow
                        label="Mis denuncias"
                        description="Consulta las denuncias que has enviado y en qué estado están."
                        actionLabel="Próximamente"
                        disabled
                    />
                    <OptionRow
                        label="Sugerencias"
                        description="Envía una sugerencia al buzón y la leeremos lo antes posible."
                        actionLabel="Enviar sugerencia"
                        href="/suggestions"
                    />
                </>
            ),
        },
        {
            id: 'session',
            title: 'Sesión',
            desc: 'Cerrar sesión · Eliminar perfil',
            icon: '/arrow-right-from-bracket-solid-full.svg',
            content: (
                <>
                    <OptionRow label="Cerrar sesión" description="Saldrás de tu cuenta en este dispositivo." actionLabel={logoutLabel} onClick={logout} />
                    <OptionRow
                        label="Eliminar perfil"
                        description={
                            isAdmin
                                ? 'Una cuenta de administrador no se puede eliminar desde aquí.'
                                : `Tendrás ${ACCOUNT_RECOVERY_DAYS} días para recuperarlo. Después se borrará de forma permanente.`
                        }
                        actionLabel="Eliminar perfil"
                        danger
                        disabled={isAdmin}
                        onClick={() => openModal('delete')}
                    />
                </>
            ),
        },
    ];

    return (
        <SettingsShell sections={sections}>
            <SettingsModal
                isOpen={modal === 'username'}
                title="Cambiar nombre de usuario"
                text={`Después tendrás que esperar ${USERNAME_COOLDOWN_DAYS} días para volver a cambiarlo.`}
                error={error}
                pending={pending}
                onClose={closeModal}
                onConfirm={submitUsername}
            >
                <div className="settings-modal-field">
                    <label className="settings-modal-label" htmlFor="settings-username">Nombre de usuario</label>
                    <Input
                        id="settings-username"
                        aria-invalid={error ? true : undefined}
                        type="text"
                        autoComplete="username"
                        value={draft}
                        onChange={(e) => {
                            setDraft(e.target.value);
                            setError('');
                        }}
                    />
                </div>
            </SettingsModal>

            <SettingsModal
                isOpen={modal === 'email'}
                title="Cambiar email"
                text="Te enviaremos un enlace al email nuevo. Hasta que lo abras sigue valiendo el de ahora."
                error={error}
                pending={pending}
                onClose={closeModal}
                onConfirm={submitEmail}
            >
                <div className="settings-modal-field">
                    <label className="settings-modal-label" htmlFor="settings-email">Nuevo email</label>
                    <Input
                        id="settings-email"
                        aria-invalid={error ? true : undefined}
                        type="email"
                        autoComplete="email"
                        value={draft}
                        onChange={(e) => {
                            setDraft(e.target.value);
                            setError('');
                        }}
                    />
                </div>
            </SettingsModal>

            <SettingsModal
                isOpen={modal === 'delete'}
                title="¿Eliminar tu perfil?"
                text={`Se cerrará tu sesión en todos tus dispositivos. Tienes ${ACCOUNT_RECOVERY_DAYS} días para recuperarlo iniciando sesión; después, tu perfil y tus datos se borrarán de forma permanente.`}
                confirmLabel="Eliminar perfil"
                pendingLabel="Eliminando…"
                danger
                error={error}
                pending={pending}
                onClose={closeModal}
                onConfirm={deleteProfile}
            >
                <div className="settings-modal-field">
                    <label className="settings-modal-check">
                        <input
                            type="checkbox"
                            checked={deleteContent}
                            onChange={(e) => setDeleteContent(e.target.checked)}
                            aria-describedby="settings-delete-content-help"
                        />
                        <span>Borrar también mis RVWs y comentarios</span>
                    </label>
                    <p className="settings-modal-text" id="settings-delete-content-help">
                        Si no la marcas, se quedarán publicados como «usuario eliminado».
                    </p>
                </div>
                <div className="settings-modal-field">
                    <label className="settings-modal-label" htmlFor="settings-delete-confirm">
                        {hasPassword ? 'Tu contraseña' : `Escribe tu nombre de usuario (${username})`}
                    </label>
                    <Input
                        id="settings-delete-confirm"
                        aria-invalid={error ? true : undefined}
                        type={hasPassword ? 'password' : 'text'}
                        autoComplete={hasPassword ? 'current-password' : 'off'}
                        autoCapitalize="none"
                        value={draft}
                        onChange={(e) => {
                            setDraft(e.target.value);
                            setError('');
                        }}
                    />
                </div>
            </SettingsModal>

            <div role="status">{toast && <div className="settings-toast">{toast}</div>}</div>
        </SettingsShell>
    );
}

/* Modal de confirmación o con un campo, sobre components/Modal */
function SettingsModal({
    isOpen,
    title,
    text,
    children,
    confirmLabel = 'Guardar',
    pendingLabel = 'Guardando…',
    danger,
    error,
    pending = false,
    onClose,
    onConfirm,
}: {
    isOpen: boolean;
    title: string;
    text?: string;
    children?: ReactNode;
    confirmLabel?: string;
    pendingLabel?: string;
    danger?: boolean;
    error?: string;
    /** Guardando: el botón se bloquea */
    pending?: boolean;
    onClose: () => void;
    onConfirm: () => void;
}) {
    return (
        <Modal isOpen={isOpen} onClose={onClose} labelledBy="settings-modal-title">
            <form
                className="settings-modal"
                onSubmit={(e) => {
                    e.preventDefault();
                    onConfirm();
                }}
                noValidate
            >
                <div className="settings-modal-header">
                    <h2 className="section-title" id="settings-modal-title">{title}</h2>
                    {text && <p className="settings-modal-text">{text}</p>}
                </div>
                {children}
                {error && (
                    <p className="settings-modal-error" role="alert">
                        {error}
                    </p>
                )}
                <div className="settings-modal-actions">
                    <Button type="button" variant="text" onClick={onClose}>
                        Cancelar
                    </Button>
                    <Button type="submit" variant={danger ? 'danger' : 'primary'} disabled={pending}>
                        {pending ? pendingLabel : confirmLabel}
                    </Button>
                </div>
            </form>
        </Modal>
    );
}
