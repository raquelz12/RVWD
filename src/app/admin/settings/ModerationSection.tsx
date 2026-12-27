'use client';

import Select from '../../../../components/Select/Select';
import Toggle from '../../../../components/Toggle/Toggle';
import { MAX_SANCTIONS, SANCTION_EXPIRY_DAYS } from '@/app/lib/adminModeration';
import { REPORT_THRESHOLDS } from '@/app/lib/adminPrefs';
import { SUSPEND_DAYS_MAX, WORD_MAX, daysLabel, type ModerationRules } from '@/app/lib/moderationRules';
import OptionRow from '../../settings/OptionRow';
import { saveRules } from './actions';
import ChipEditor from './ChipEditor';
import { useSaved } from './useSaved';

const AUTO_HIDE_OPTIONS = REPORT_THRESHOLDS.map((n) => ({ value: String(n), label: `${n} denuncias` }));
/** Al encenderlo */
const FIRST_AUTO_HIDE = 5;

/** Las reglas de moderación, iguales para todos los admin */
export default function ModerationSection({ rules, notify }: { rules: ModerationRules; notify: (message: string) => void }) {
    const [{ suspendDays, autoHideAt, words }, change] = useSaved(rules, saveRules, notify);

    return (
        <>
            <OptionRow
                label="Sanciones"
                value={`Baneo con ${MAX_SANCTIONS} sanciones activas · Caducan a los ${SANCTION_EXPIRY_DAYS} días`}
                description="No se cambia desde aquí: es lo que prometen las Normas de la comunidad."
            />

            <div className="settings-block">
                <div className="settings-block-head">
                    <div>
                        <span className="settings-option-label">Duraciones de suspensión</span>
                        <span className="settings-option-description">Las opciones que salen al suspender una cuenta.</span>
                    </div>
                </div>
                <ChipEditor
                    items={suspendDays.map(String)}
                    onChange={(list) => {
                        if (list.length === 0) notify('Tiene que quedar al menos una duración.');
                        else change({ suspendDays: list.map(Number).sort((a, b) => a - b) });
                    }}
                    placeholder="Días (p. ej. 14)"
                    inputLabel="Añadir duración en días"
                    format={(value) => daysLabel(Number(value))}
                    normalize={(value) => String(parseInt(value, 10) || '')}
                    validate={(value) =>
                        Number(value) < 1 || Number(value) > SUSPEND_DAYS_MAX
                            ? `Escribe un número de días entre 1 y ${SUSPEND_DAYS_MAX}.`
                            : suspendDays.includes(Number(value))
                              ? 'Esa duración ya está.'
                              : null
                    }
                />
            </div>

            <OptionRow
                label="Ocultar automáticamente"
                description="Oculta una RVW o un comentario al llegar a este número de denuncias pendientes. Para que vuelva a verse, hay que publicarlo desde Contenido."
                control={
                    <>
                        {autoHideAt !== null && (
                            <Select
                                className="settings-inline-select"
                                ariaLabel="Denuncias para ocultar"
                                options={AUTO_HIDE_OPTIONS}
                                value={String(autoHideAt)}
                                onChange={(value) => change({ autoHideAt: Number(value) })}
                            />
                        )}
                        <Toggle
                            checked={autoHideAt !== null}
                            onChange={(on) => change({ autoHideAt: on ? FIRST_AUTO_HIDE : null })}
                            label="Ocultar automáticamente"
                        />
                    </>
                }
            />

            <div className="settings-block">
                <div className="settings-block-head">
                    <div>
                        <span className="settings-option-label">Palabras prohibidas</span>
                        <span className="settings-option-description">
                            Las RVWs y comentarios que contengan alguna se publican, pero aparecen en Denuncias. También sirven frases.
                        </span>
                    </div>
                    <span className="admin-block-count">{words.length}</span>
                </div>
                <ChipEditor
                    items={words}
                    onChange={(list) => change({ words: list })}
                    placeholder="Añadir palabra o frase"
                    inputLabel="Añadir palabra o frase prohibida"
                    validate={(value) => (value.length > WORD_MAX ? `Como mucho ${WORD_MAX} caracteres.` : /[\p{L}\p{N}]/u.test(value) ? null : 'Escribe alguna letra o número.')}
                    emptyText="No hay palabras prohibidas."
                />
            </div>
        </>
    );
}
