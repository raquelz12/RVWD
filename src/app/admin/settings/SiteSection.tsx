'use client';

import { useState } from 'react';
import Input from '../../../../components/Input/Input';
import Select from '../../../../components/Select/Select';
import TextArea from '../../../../components/TextArea/TextArea';
import Toggle from '../../../../components/Toggle/Toggle';
import { MAINTENANCE_MESSAGE_MAX, NOTICE_MAX, type NoticeTone, type SiteNotice, type SiteSettings } from '@/app/lib/siteSettings';
import { tryAction, type ActionResult } from '@/lib/tryAction';
import OptionRow from '../../settings/OptionRow';
import AdminDialog from '../AdminDialog';
import { useAdminAction } from '../useAdminAction';
import { saveMaintenance, saveNotice, saveRegistration } from './actions';

const NOTICE_TONES = [
    { value: 'info', label: 'Informativo' },
    { value: 'warning', label: 'Importante' },
];

type SiteModal = 'maintenance-on' | 'maintenance-edit' | 'registration-off' | 'notice' | null;

/** Mantenimiento, registro y aviso general */
export default function SiteSection({ settings, notify }: { settings: SiteSettings; notify: (message: string) => void }) {
    const { maintenance: maintenanceInfo, registrationOpen: registration, notice } = settings;
    const maintenance = maintenanceInfo.active;
    const [maintenanceDraft, setMaintenanceDraft] = useState(maintenanceInfo);
    const [noticeDraft, setNoticeDraft] = useState<SiteNotice>({ text: '', tone: 'info' });
    const [modal, setModal] = useState<SiteModal>(null);
    const { run, pending, error, setError } = useAdminAction();
    const close = () => setModal(null);

    /** Guarda y cierra el modal. Con error, el modal se queda abierto y lo enseña */
    const save = (call: () => Promise<ActionResult>, message: string) => run(call, () => { close(); notify(message); });
    /** Los interruptores que se guardan al momento, sin modal: el error sale en el aviso */
    const saveNow = async (call: Promise<ActionResult>, message: string) => {
        const { error: failed } = await tryAction(call);
        notify(failed ?? message);
    };

    return (
        <>
            <OptionRow
                label="Modo mantenimiento"
                value={
                    maintenance ? (
                        <span className="admin-value-alert">
                            Activado: la web está cerrada
                            {maintenanceInfo.returnTime && ` · vuelta prevista a las ${maintenanceInfo.returnTime}`}
                        </span>
                    ) : (
                        'Desactivado'
                    )
                }
                description="Cierra la web a todo el mundo menos a los admin. Tarda unos segundos en notarse."
                control={
                    <>
                        {maintenance ? (
                            <button
                                type="button"
                                className="admin-text-btn"
                                onClick={() => {
                                    setMaintenanceDraft(maintenanceInfo);
                                    setError('');
                                    setModal('maintenance-edit');
                                }}
                            >
                                Editar mensaje
                            </button>
                        ) : (
                            <a href="/maintenance" target="_blank" rel="noopener noreferrer" className="admin-text-btn">
                                Ver página ↗
                            </a>
                        )}
                        <Toggle
                            checked={maintenance}
                            onChange={(on) => {
                                if (on) {
                                    setMaintenanceDraft(maintenanceInfo);
                                    setError('');
                                    setModal('maintenance-on');
                                }
                                else {
                                    saveNow(saveMaintenance({ ...maintenanceInfo, active: false }), 'La web vuelve a estar abierta');
                                }
                            }}
                            label="Modo mantenimiento"
                        />
                    </>
                }
            />
            <OptionRow
                label="Registro de usuarios"
                value={registration ? 'Abierto' : <span className="admin-value-alert">Cerrado</span>}
                description="Ciérralo si hay una ola de cuentas de spam. Quien ya tiene cuenta puede seguir entrando."
                control={
                    <Toggle
                        checked={registration}
                        onChange={(on) => {
                            if (!on) {
                                setError('');
                                setModal('registration-off');
                            }
                            else saveNow(saveRegistration(true), 'Registro abierto');
                        }}
                        label="Registro de usuarios abierto"
                    />
                }
            />
            <OptionRow
                label="Aviso general"
                value={notice ? `«${notice.text}»` : 'Sin aviso'}
                description="Un mensaje que sale arriba en toda la web."
                actionLabel={notice ? 'Cambiar' : 'Añadir'}
                onClick={() => {
                    setNoticeDraft(notice ?? { text: '', tone: 'info' });
                    setError('');
                    setModal('notice');
                }}
            />

            <AdminDialog
                isOpen={modal === 'maintenance-on' || modal === 'maintenance-edit'}
                title={modal === 'maintenance-on' ? '¿Activar el modo mantenimiento?' : 'Mensaje de mantenimiento'}
                text={
                    modal === 'maintenance-on'
                        ? 'Nadie salvo admin podrá usar la web hasta que lo desactives. Esto es lo que verán:'
                        : 'Lo que ven los usuarios en la página de mantenimiento.'
                }
                confirmLabel={modal === 'maintenance-on' ? 'Activar' : 'Guardar'}
                danger={modal === 'maintenance-on'}
                error={error}
                pending={pending}
                onClose={close}
                onConfirm={() => {
                    if (!maintenanceDraft.message.trim()) return setError('Escribe el mensaje que verán los usuarios.');
                    save(() => saveMaintenance({ ...maintenanceDraft, active: true }), modal === 'maintenance-on' ? 'Modo mantenimiento activado' : 'Mensaje guardado');
                }}
            >
                <div className="modal-field">
                    <label htmlFor="admin-settings-maintenance-message" className="admin-dialog-label">Mensaje</label>
                    <TextArea
                        id="admin-settings-maintenance-message"
                        maxLength={MAINTENANCE_MESSAGE_MAX}
                        aria-invalid={error ? true : undefined}
                        value={maintenanceDraft.message}
                        onChange={(e) => {
                            setMaintenanceDraft({ ...maintenanceDraft, message: e.target.value });
                            setError('');
                        }}
                        rows={3}
                    />
                </div>
                <div className="modal-field">
                    <label htmlFor="admin-settings-maintenance-time" className="admin-dialog-label">Vuelta prevista (opcional)</label>
                    <Input
                        id="admin-settings-maintenance-time"
                        type="time"
                        value={maintenanceDraft.returnTime}
                        onChange={(e) => setMaintenanceDraft({ ...maintenanceDraft, returnTime: e.target.value })}
                    />
                </div>
            </AdminDialog>
            <AdminDialog
                isOpen={modal === 'registration-off'}
                title="¿Cerrar el registro?"
                text="No se podrán crear cuentas nuevas hasta que lo vuelvas a abrir."
                confirmLabel="Cerrar registro"
                danger
                error={error}
                pending={pending}
                onClose={close}
                onConfirm={() => save(() => saveRegistration(false), 'Registro cerrado')}
            />
            <AdminDialog
                isOpen={modal === 'notice'}
                title={notice ? 'Cambiar aviso general' : 'Añadir aviso general'}
                confirmLabel="Publicar aviso"
                error={error}
                pending={pending}
                onClose={close}
                onConfirm={() => {
                    if (!noticeDraft.text.trim()) return setError('Escribe el texto del aviso.');
                    save(() => saveNotice(noticeDraft), 'Aviso publicado');
                }}
            >
                <div className="modal-field">
                    <label htmlFor="admin-settings-notice-text" className="admin-dialog-label">Texto</label>
                    <TextArea
                        id="admin-settings-notice-text"
                        maxLength={NOTICE_MAX}
                        aria-invalid={error ? true : undefined}
                        value={noticeDraft.text}
                        onChange={(e) => { setNoticeDraft({ ...noticeDraft, text: e.target.value }); setError(''); }}
                        rows={3}
                        placeholder="p. ej. Mañana de 2 a 4 h habrá mantenimiento."
                    />
                </div>
                <div className="modal-field">
                    <span id="admin-settings-notice-tone-label" className="admin-dialog-label">Tipo</span>
                    <Select
                        labelledBy="admin-settings-notice-tone-label"
                        options={NOTICE_TONES}
                        value={noticeDraft.tone}
                        onChange={(v) => setNoticeDraft({ ...noticeDraft, tone: v as NoticeTone })}
                    />
                </div>
                {notice && (
                    <button
                        type="button"
                        className="admin-text-btn danger admin-remove-notice"
                        disabled={pending}
                        onClick={() => save(() => saveNotice(null), 'Aviso quitado')}
                    >
                        Quitar el aviso
                    </button>
                )}
            </AdminDialog>
        </>
    );
}
