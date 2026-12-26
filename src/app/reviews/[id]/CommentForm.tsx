'use client';

import { useState, useTransition, type FocusEvent, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import Button from '../../../../components/Button/Button';
import Input from '../../../../components/Input/Input';
import TextArea from '../../../../components/TextArea/TextArea';
import { useModal } from '@/context/ModalContext';
import { COMMENT_MAX } from '@/app/lib/commentRules';
import { tryAction, type ActionResult } from '@/lib/tryAction';

interface CommentFormProps {
    /** caja: con contador y botones; linea: el campo del cajón de móvil, con el avión de papel */
    variant: 'caja' | 'linea';
    label: string;
    placeholder: string;
    submitLabel: string;
    initialText?: string;
    save: (text: string) => Promise<ActionResult>;
    /** Al guardarse, después de vaciar el campo */
    onSaved?: () => void;
    /** Con él sale "Cancelar", y Escape también cierra */
    onCancel?: () => void;
    autoFocus?: boolean;
    className?: string;
    /** Lo que va delante del campo (quien comenta) */
    children?: ReactNode;
}

/** Comentar, responder y editar un comentario */
export default function CommentForm({
    variant, label, placeholder, submitLabel, initialText = '', save, onSaved, onCancel, autoFocus, className, children,
}: CommentFormProps) {
    const { requireLogin } = useModal();
    const [text, setText] = useState(initialText);
    const [error, setError] = useState('');
    const [saving, startSaving] = useTransition();
    // Solo la @ de a quien se responde no es una respuesta
    const canSave = !saving && text.trim() !== '' && text.trim() !== initialText.trim();

    const submit = (e: FormEvent) => {
        e.preventDefault();
        if (!canSave) return;
        requireLogin(() => startSaving(async () => {
            const result = await tryAction(save(text));
            setError(result.error ?? '');
            if (result.error) return;
            setText(initialText);
            onSaved?.();
        }));
    };

    const field = {
        'aria-label': label,
        placeholder,
        maxLength: COMMENT_MAX,
        value: text,
        autoFocus,
        // Al responder a alguien, se escribe después de su @
        onFocus: (e: FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => e.target.setSelectionRange(e.target.value.length, e.target.value.length),
    };

    // Escape cierra la caja y no llega al cajón de comentarios
    const handleKeyDown = (e: KeyboardEvent) => {
        if (!onCancel || e.key !== 'Escape') return;
        e.stopPropagation();
        e.nativeEvent.stopImmediatePropagation();
        onCancel();
    };

    const errorText = error && <p className="comment-form-error" role="alert">{error}</p>;

    if (variant === 'linea') {
        return (
            <form className={className} onSubmit={submit} onKeyDown={handleKeyDown}>
                {children}
                <div className="sheet-input-pill">
                    <Input type="text" {...field} onChange={(e) => setText(e.target.value)} />
                    <button type="submit" className="sheet-send-btn" aria-label={submitLabel} disabled={!canSave}>
                        <img src="/paper-plane-regular-full.svg" alt="" />
                    </button>
                </div>
                {errorText}
            </form>
        );
    }

    return (
        <form className={className} onSubmit={submit} onKeyDown={handleKeyDown}>
            {children}
            <TextArea {...field} onChange={(e) => setText(e.target.value)} />
            {errorText}
            <div className="single-review-comment-footer">
                <span className="single-review-comment-length">{text.length}/{COMMENT_MAX}</span>
                <div className="comment-form-buttons">
                    {onCancel && <Button variant="text" type="button" onClick={onCancel}>Cancelar</Button>}
                    <Button variant="primary" type="submit" disabled={!canSave}>{submitLabel}</Button>
                </div>
            </div>
        </form>
    );
}
