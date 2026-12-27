'use client';

import { useState } from 'react';
import Button from '../../../../components/Button/Button';
import Input from '../../../../components/Input/Input';
import Select from '../../../../components/Select/Select';
import TextArea from '../../../../components/TextArea/TextArea';
import {
    SIGNATURE_MAX, TEMPLATE_LABEL_MAX, TEMPLATE_TEXT_MAX, TYPE_LABEL, type InboxType, type ReplySettings, type ReplyTemplate,
} from '@/app/lib/inbox';
import OptionRow from '../../settings/OptionRow';
import AdminDialog from '../AdminDialog';
import { useAdminAction } from '../useAdminAction';
import { deleteTemplate, saveSignature, saveTemplate } from './actions';

const TEMPLATE_TYPE_OPTIONS = (Object.keys(TYPE_LABEL) as InboxType[]).map((t) => ({ value: t, label: TYPE_LABEL[t] }));

/** Las plantillas y la firma de la Bandeja, iguales para todos los admin */
export default function InboxSection({ replies, notify }: { replies: ReplySettings; notify: (message: string) => void }) {
    const { templates, signature } = replies;
    const [editing, setEditing] = useState<ReplyTemplate | null>(null);
    const [toDelete, setToDelete] = useState<ReplyTemplate | null>(null);
    const [signatureDraft, setSignatureDraft] = useState<string | null>(null);
    // Uno para los tres modales: solo se abre uno cada vez
    const { run, pending, error, setError } = useAdminAction();

    const startNew = () => {
        setEditing({ id: '', type: 'contacto', label: '', text: '' });
        setError('');
    };

    const save = () => {
        if (!editing) return;
        if (!editing.label.trim() || !editing.text.trim()) return setError('Pon un nombre y el texto de la plantilla.');
        run(() => saveTemplate(editing), () => {
            setEditing(null);
            notify(editing.id ? 'Plantilla guardada' : 'Plantilla creada');
        });
    };

    return (
        <>
            <div className="settings-block">
                <div className="settings-block-head">
                    <div>
                        <span className="settings-option-label">Plantillas de respuesta</span>
                        <span className="settings-option-description">
                            Salen en «Usar plantilla» al responder. El saludo y la firma se añaden solos.
                        </span>
                    </div>
                    <Button variant="outline" className="admin-block-btn" onClick={startNew}>
                        Nueva plantilla
                    </Button>
                </div>
                {TEMPLATE_TYPE_OPTIONS.map(({ value: type, label }) => {
                    const list = templates.filter((t) => t.type === type);
                    return (
                        <div key={type} className="admin-template-group">
                            <span className="admin-template-group-title">{label}</span>
                            {list.length === 0 ? (
                                <p className="admin-chip-empty">Sin plantillas.</p>
                            ) : (
                                <ul className="admin-templates">
                                    {list.map((t) => (
                                        <li key={t.id} className="admin-template">
                                            <span className="admin-template-text">
                                                <span className="admin-template-label">{t.label}</span>
                                                <span className="admin-template-preview">{t.text}</span>
                                            </span>
                                            <span className="admin-template-actions">
                                                <button
                                                    type="button"
                                                    className="admin-text-btn"
                                                    onClick={() => { setEditing(t); setError(''); }}
                                                    aria-label={`Editar la plantilla «${t.label}»`}
                                                >
                                                    Editar
                                                </button>
                                                <button
                                                    type="button"
                                                    className="admin-text-btn danger"
                                                    onClick={() => { setToDelete(t); setError(''); }}
                                                    aria-label={`Borrar la plantilla «${t.label}»`}
                                                >
                                                    Borrar
                                                </button>
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    );
                })}
            </div>

            <OptionRow
                label="Firma"
                value={<span className="admin-signature-preview">{signature}</span>}
                description="Se añade al final de cada respuesta."
                onClick={() => {
                    setSignatureDraft(signature);
                    setError('');
                }}
            />

            {/* Montados solo con datos: su contenido lee editing / toDelete / signatureDraft */}
            {editing && (
                <AdminDialog
                    isOpen
                    title={editing.id ? 'Editar plantilla' : 'Nueva plantilla'}
                    confirmLabel="Guardar"
                    error={error}
                    onClose={() => setEditing(null)}
                    pending={pending}
                    onConfirm={save}
                >
                    <div className="modal-field">
                        <span id="admin-settings-template-type-label" className="admin-dialog-label">Para</span>
                        <Select
                            labelledBy="admin-settings-template-type-label"
                            options={TEMPLATE_TYPE_OPTIONS}
                            value={editing.type}
                            onChange={(v) => setEditing({ ...editing, type: v as InboxType })}
                        />
                    </div>
                    <div className="modal-field">
                        <label htmlFor="admin-settings-template-label" className="admin-dialog-label">Nombre</label>
                        <Input
                            id="admin-settings-template-label"
                            maxLength={TEMPLATE_LABEL_MAX}
                            aria-invalid={error && !editing.label.trim() ? true : undefined}
                            type="text"
                            placeholder="p. ej. Gracias por escribir"
                            value={editing.label}
                            onChange={(e) => { setEditing({ ...editing, label: e.target.value }); setError(''); }}
                        />
                    </div>
                    <div className="modal-field">
                        <label htmlFor="admin-settings-template-text" className="admin-dialog-label">Texto</label>
                        <TextArea
                            id="admin-settings-template-text"
                            maxLength={TEMPLATE_TEXT_MAX}
                            aria-invalid={error && !editing.text.trim() ? true : undefined}
                            value={editing.text}
                            onChange={(e) => { setEditing({ ...editing, text: e.target.value }); setError(''); }}
                            rows={5}
                            placeholder="Escribe la respuesta, sin saludo ni firma..."
                        />
                    </div>
                </AdminDialog>
            )}
            {toDelete && (
                <AdminDialog
                    isOpen
                    title="¿Borrar esta plantilla?"
                    text={<>Se borrará «{toDelete.label}». No afecta a las respuestas ya enviadas.</>}
                    confirmLabel="Borrar"
                    danger
                    error={error}
                    pending={pending}
                    onClose={() => setToDelete(null)}
                    onConfirm={() => run(() => deleteTemplate(toDelete.id), () => { setToDelete(null); notify('Plantilla borrada'); })}
                />
            )}
            {signatureDraft !== null && (
                <AdminDialog
                    isOpen
                    title="Cambiar firma"
                    confirmLabel="Guardar"
                    error={error}
                    onClose={() => setSignatureDraft(null)}
                    pending={pending}
                    onConfirm={() => {
                        if (!signatureDraft.trim()) return setError('La firma no puede estar vacía.');
                        run(() => saveSignature(signatureDraft), () => { setSignatureDraft(null); notify('Firma guardada'); });
                    }}
                >
                    <div className="modal-field">
                        <label htmlFor="admin-settings-signature" className="admin-dialog-label">Firma</label>
                        <TextArea
                            id="admin-settings-signature"
                            maxLength={SIGNATURE_MAX}
                            aria-invalid={error ? true : undefined}
                            value={signatureDraft}
                            onChange={(e) => { setSignatureDraft(e.target.value); setError(''); }}
                            rows={3}
                        />
                    </div>
                </AdminDialog>
            )}
        </>
    );
}
