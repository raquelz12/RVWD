'use client';

// Los modales para sancionar, suspender y banear. Los comparten las fichas de usuario, denuncia y contenido
import { useState } from 'react';
import Select from '../../../components/Select/Select';
import TextArea from '../../../components/TextArea/TextArea';
import type { MoreMenuItem } from '../../../components/MoreMenu/MoreMenu';
import {
    AUTO_SUSPEND_DAYS, BAN_REASONS, MAX_SANCTIONS, NOTE_MAX, SANCTION_REASONS, nextSanction, sanctionHint,
    type AdminPerson, type ContentType, type UserSanction,
} from '@/app/lib/adminModeration';
import { daysLabel } from '@/app/lib/moderationRules';
import AdminDialog, { NotifyCheckbox } from './AdminDialog';
import { addSanction, banUser, reactivateUser, removeSanction, suspendUser } from './actions';
import { useAdminAction } from './useAdminAction';

export type AccountDialog =
    | { kind: 'sanction' | 'suspend' | 'liftSuspension' | 'ban' | 'unban' }
    | { kind: 'removeSanction'; sanction: UserSanction };

interface AccountDialogsProps {
    user: AdminPerson;
    /** El abierto, o null */
    dialog: AccountDialog | null;
    onClose: () => void;
    /** Las duraciones que se pueden elegir al suspender (Admin > Ajustes) */
    suspendDays: number[];
    /** Motivo de sanción ya elegido, según la denuncia */
    presetReason?: string;
    /** Se sanciona desde una denuncia sin resolver o ya resuelta */
    report?: { id: string; isPending: boolean };
    /** Se sanciona desde un contenido */
    content?: { type: ContentType; id: string; pendingReports: number };
}

/** Se montan al abrirse, así que cada vez empiezan de cero */
export default function AccountDialogs({ dialog, ...props }: AccountDialogsProps) {
    if (!dialog) return null;
    return dialog.kind === 'sanction' ? <SanctionDialog {...props} /> : <OtherDialog {...props} dialog={dialog} />;
}

function SanctionDialog({ user, onClose, presetReason = '', report, content }: Omit<AccountDialogsProps, 'dialog'>) {
    const { run, pending, error, setError } = useAdminAction();
    const [reason, setReason] = useState(presetReason);
    const [note, setNote] = useState('');
    const [notify, setNotify] = useState(true);
    const [applyReports, setApplyReports] = useState(true);
    const firstName = user.name.split(' ')[0];
    const bans = nextSanction(user.sanctions) === 'baneo';
    const pendingReports = content?.pendingReports ?? 0;

    const confirm = () => {
        if (!reason || !note.trim()) {
            setError('Debes completar todos los campos para añadir la sanción.');
            return;
        }
        run(() => addSanction({
            userId: user.id, reason, note, notify, reportId: report?.id,
            content: content && { type: content.type, id: content.id, applyReports },
        }), onClose);
    };

    return (
        <AdminDialog
            isOpen
            title={`Añadir sanción a ${firstName}`}
            text={[
                `${Math.min(user.sanctions, MAX_SANCTIONS)}/${MAX_SANCTIONS} · ${sanctionHint(user.sanctions, firstName)}`,
                report?.isPending && 'La denuncia se marcará como aplicada.',
                content && 'La sanción quedará asociada a este contenido.',
            ].filter(Boolean).join(' ')}
            confirmLabel="Añadir sanción"
            error={error}
            pending={pending}
            onClose={onClose}
            onConfirm={confirm}
        >
            <div className="modal-field">
                <span id="sanction-reason-label" className="admin-dialog-label">Motivo</span>
                <Select
                    labelledBy="sanction-reason-label"
                    invalid={!!error && !reason}
                    options={SANCTION_REASONS}
                    value={reason}
                    onChange={(value) => {
                        setReason(value);
                        setError('');
                    }}
                    placeholder="Seleccionar motivo"
                />
            </div>
            <NoteField
                id="sanction-note"
                value={note}
                invalid={!!error && !note.trim()}
                placeholder="Escribe el contexto para el equipo de moderación..."
                onChange={(value) => {
                    setNote(value);
                    setError('');
                }}
            />
            {pendingReports > 0 && (
                <NotifyCheckbox
                    checked={applyReports}
                    onChange={setApplyReports}
                    label={`Marcar ${pendingReports === 1 ? 'la denuncia pendiente como aplicada' : `las ${pendingReports} denuncias pendientes como aplicadas`}.`}
                />
            )}
            {!bans && <NotifyCheckbox checked={notify} onChange={setNotify} />}
        </AdminDialog>
    );
}

/** Nota interna de los modales */
export function NoteField({ id, value, invalid, placeholder, label = 'Nota interna', onChange }: {
    id: string; value: string; invalid?: boolean; placeholder: string; label?: string; onChange: (value: string) => void;
}) {
    return (
        <div className="modal-field">
            <label htmlFor={id} className="admin-dialog-label">{label}</label>
            <TextArea
                id={id}
                aria-invalid={invalid || undefined}
                value={value}
                onChange={(e) => onChange(e.target.value.slice(0, NOTE_MAX))}
                rows={4}
                placeholder={placeholder}
            />
        </div>
    );
}

function OtherDialog({ user, dialog, suspendDays, onClose }: {
    user: AdminPerson;
    dialog: Exclude<AccountDialog, { kind: 'sanction' }>;
    suspendDays: number[];
    onClose: () => void;
}) {
    const { run, pending, error, setError } = useAdminAction();
    const [notify, setNotify] = useState(true);
    const [days, setDays] = useState(suspendDays.includes(AUTO_SUSPEND_DAYS) ? AUTO_SUSPEND_DAYS : suspendDays[0]);
    const [banReason, setBanReason] = useState('');
    const firstName = user.name.split(' ')[0];
    const common = { isOpen: true, error, pending, onClose };
    const notifyBox = <NotifyCheckbox checked={notify} onChange={setNotify} />;

    if (dialog.kind === 'removeSanction') {
        const { sanction } = dialog;
        return (
            <AdminDialog
                {...common}
                title="¿Quitar esta sanción?"
                text={
                    <>
                        La sanción por <strong>{sanction.reason}</strong> ({sanction.type}) dejará de contar para {firstName}.
                        {user.status === 'suspendido' && ' La suspensión no se levanta: hay que hacerlo aparte.'}
                        {user.status === 'baneado' && ' El baneo no se quita: hay que hacerlo aparte.'}
                    </>
                }
                confirmLabel="Quitar sanción"
                onConfirm={() => run(() => removeSanction(sanction.id, notify), onClose)}
            >
                {notifyBox}
            </AdminDialog>
        );
    }
    if (dialog.kind === 'suspend') {
        return (
            <AdminDialog
                {...common}
                title={`Suspender a ${firstName}`}
                text="El usuario no podrá publicar ni comentar durante el periodo elegido."
                confirmLabel="Confirmar suspensión"
                onConfirm={() => run(() => suspendUser(user.id, days, notify), onClose)}
            >
                <div className="modal-field">
                    <span id="suspend-days-label" className="admin-dialog-label">Duración</span>
                    <Select labelledBy="suspend-days-label" options={suspendDays.map((n) => ({ value: String(n), label: daysLabel(n) }))} value={String(days)} onChange={(value) => setDays(Number(value))} placeholder="Seleccionar duración" />
                </div>
                {notifyBox}
            </AdminDialog>
        );
    }
    if (dialog.kind === 'ban') {
        return (
            <AdminDialog
                {...common}
                title={`¿Banear a ${firstName}?`}
                text="Se cerrarán sus sesiones y no podrá entrar hasta que se le quite el baneo. Verá el motivo al intentarlo y en un correo."
                confirmLabel="Confirmar baneo"
                danger
                onConfirm={() => {
                    if (!banReason) setError('Elige un motivo para banear la cuenta.');
                    else run(() => banUser(user.id, banReason), onClose);
                }}
            >
                <div className="modal-field">
                    <span id="ban-reason-label" className="admin-dialog-label">Motivo</span>
                    <Select
                        labelledBy="ban-reason-label"
                        invalid={!!error && !banReason}
                        options={BAN_REASONS}
                        value={banReason}
                        onChange={(value) => {
                            setBanReason(value);
                            setError('');
                        }}
                        placeholder="Seleccionar motivo"
                    />
                </div>
            </AdminDialog>
        );
    }
    const isUnban = dialog.kind === 'unban';
    return (
        <AdminDialog
            {...common}
            title={isUnban ? `¿Desbanear a ${firstName}?` : `¿Levantar la suspensión de ${firstName}?`}
            text={isUnban
                ? 'La cuenta volverá a estar activa y el usuario podrá iniciar sesión, publicar y comentar de nuevo.'
                : 'La cuenta volverá a estar activa antes de que acabe el periodo de suspensión.'}
            confirmLabel={isUnban ? 'Confirmar desbaneo' : 'Levantar suspensión'}
            onConfirm={() => run(() => reactivateUser(user.id, notify), onClose)}
        >
            {notifyBox}
        </AdminDialog>
    );
}

/** Suspender o levantar la suspensión, para el menú ⋮. Con los admins no hay nada que hacer */
export const suspensionItems = (user: AdminPerson, open: (dialog: AccountDialog) => void): MoreMenuItem[] =>
    user.role === 'admin' ? []
        : user.status === 'activo' ? [{ label: 'Suspender cuenta', warning: true, onClick: () => open({ kind: 'suspend' }) }]
            : user.status === 'suspendido' ? [{ label: 'Levantar suspensión', onClick: () => open({ kind: 'liftSuspension' }) }]
                : [];
