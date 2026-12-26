'use client';

import { useState } from 'react';
import { TARGET_LABEL } from '@/app/lib/adminModeration';
import { DELETED_USER } from '@/app/lib/reviewCard';
import type { AdminContentRow } from '@/lib/admin/content';
import { NoteField } from '../AccountDialogs';
import AdminDialog, { NotifyCheckbox } from '../AdminDialog';
import { moderateContent } from '../actions';
import { useAdminAction } from '../useAdminAction';

/** En qué estado se queda */
export type ModerationAction = 'oculta' | 'eliminada';

interface Props {
    action: ModerationAction;
    item: AdminContentRow;
    onClose: () => void;
}

// Confirmación de Ocultar / Eliminar contenido (listado y detalle), sobre AdminDialog.
// Se monta al abrirse, así que el estado empieza limpio cada vez.
export default function ModerateContentModal({ action, item, onClose }: Props) {
    const [note, setNote] = useState('');
    const [notifyAuthor, setNotifyAuthor] = useState(true);
    const [applyReports, setApplyReports] = useState(true);
    const { run, pending, error, setError } = useAdminAction();
    const { pendingReports } = item;
    const isHide = action === 'oculta';

    const confirm = () => {
        if (!note.trim()) setError(`Añade una nota interna para ${isHide ? 'ocultar' : 'eliminar'} el contenido.`);
        else run(() => moderateContent(item.type, item.id, action, { note, notifyAuthor, applyReports }), onClose);
    };

    return (
        <AdminDialog
            isOpen
            title={isHide ? '¿Ocultar este contenido?' : '¿Eliminar este contenido?'}
            text={
                isHide
                    ? 'Dejará de verse en la web y de contar en las notas medias. Puedes volver a mostrarlo cuando quieras.'
                    : 'Se quitará de la web. Podrás restaurarlo durante 90 días; después se borra del todo.'
            }
            confirmLabel={isHide ? 'Ocultar' : 'Eliminar'}
            danger={!isHide}
            error={error}
            pending={pending}
            onClose={onClose}
            onConfirm={confirm}
        >
            <blockquote className="content-modal-preview">
                <strong>{TARGET_LABEL[item.type]} · {item.subject}</strong> «{item.excerpt}»
                <span>{item.author?.username ?? DELETED_USER}</span>
            </blockquote>
            <NoteField
                id="content-moderation-note"
                value={note}
                invalid={!!error && !note.trim()}
                placeholder={`Explica por qué se ${isHide ? 'oculta' : 'elimina'} para el equipo de moderación...`}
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
            {item.author && <NotifyCheckbox checked={notifyAuthor} onChange={setNotifyAuthor} label="Avisar al autor." />}
        </AdminDialog>
    );
}
