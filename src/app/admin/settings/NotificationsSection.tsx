'use client';

import Select from '../../../../components/Select/Select';
import Toggle from '../../../../components/Toggle/Toggle';
import { DEFAULT_ADMIN_PREFS, REPORT_THRESHOLDS, type AdminNoticeKind, type AdminPrefs } from '@/app/lib/adminPrefs';
import OptionRow from '../../settings/OptionRow';
import { saveAdminPrefs } from './actions';
import { useSaved } from './useSaved';

const ROWS: { key: AdminNoticeKind; label: string }[] = [
    { key: 'reports', label: 'Nueva denuncia' },
    { key: 'contact', label: 'Mensaje de contacto' },
    { key: 'suggestions', label: 'Nueva sugerencia' },
];

const URGENT_OPTIONS = REPORT_THRESHOLDS.map((n) => ({ value: String(n), label: `${n} denuncias` }));

/** Los avisos del panel: cada admin elige los suyos */
export default function NotificationsSection({ prefs, notify }: { prefs: AdminPrefs; notify: (message: string) => void }) {
    const [saved, change] = useSaved(prefs, saveAdminPrefs, notify);
    const setChannel = (key: AdminNoticeKind, channel: 'bell' | 'email', on: boolean) => change({ [key]: { ...saved[key], [channel]: on } });

    return (
        <>
            <div className="settings-block">
                <div className="settings-block-head">
                    <div>
                        <span className="settings-option-label">Avisos</span>
                        <span className="settings-option-description">Elige por dónde te llega cada aviso. Solo cambian los tuyos.</span>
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
                        {ROWS.map(({ key, label }) => (
                            <tr key={key}>
                                <th scope="row">{label}</th>
                                <td><Toggle checked={saved[key].bell} onChange={(on) => setChannel(key, 'bell', on)} label={`${label} en la campana`} /></td>
                                <td><Toggle checked={saved[key].email} onChange={(on) => setChannel(key, 'email', on)} label={`${label} por email`} /></td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            <OptionRow
                label="Aviso urgente"
                description="Si un contenido o un perfil llega a este número de denuncias, te avisamos por la campana y por email aunque tengas el resto apagado."
                control={
                    <>
                        {saved.urgentAt !== null && (
                            <Select
                                className="settings-inline-select"
                                ariaLabel="Denuncias para el aviso urgente"
                                options={URGENT_OPTIONS}
                                value={String(saved.urgentAt)}
                                onChange={(value) => change({ urgentAt: Number(value) })}
                            />
                        )}
                        <Toggle
                            checked={saved.urgentAt !== null}
                            onChange={(on) => change({ urgentAt: on ? DEFAULT_ADMIN_PREFS.urgentAt : null })}
                            label="Aviso urgente"
                        />
                    </>
                }
            />
            <OptionRow
                label="Resumen diario por email"
                description="Un correo cada mañana, entre las 8 y las 10, con lo pendiente: denuncias, mensajes y sugerencias. Si no hay nada, no se envía."
                control={<Toggle checked={saved.digest} onChange={(on) => change({ digest: on })} label="Resumen diario por email" />}
            />
        </>
    );
}
