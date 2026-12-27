'use client';

import { useState } from 'react';
import Button from '../../../../components/Button/Button';
import Input from '../../../../components/Input/Input';

/** Lista de valores en "pastillas" con ✕ y un campo para añadir */
export default function ChipEditor({
    items,
    onChange,
    placeholder,
    inputLabel,
    format = (v) => v,
    normalize = (v) => v.trim().toLowerCase(),
    validate,
    addLabel = 'Añadir',
    emptyText,
}: {
    items: string[];
    onChange: (items: string[]) => void;
    placeholder: string;
    /** Nombre del campo para lectores de pantalla (no tiene etiqueta visible) */
    inputLabel: string;
    format?: (value: string) => string;
    normalize?: (value: string) => string;
    validate?: (value: string) => string | null;
    addLabel?: string;
    emptyText?: string;
}) {
    const [draft, setDraft] = useState('');
    const [error, setError] = useState('');

    const add = () => {
        if (!draft.trim()) return;
        // normalize puede dejarlo vacío (p. ej. "abc" en días): lo dice validate
        const value = normalize(draft);
        const problem = validate?.(value) ?? (items.includes(value) ? 'Ya está en la lista.' : null);
        if (problem) {
            setError(problem);
            return;
        }
        onChange([...items, value]);
        setDraft('');
        setError('');
    };

    return (
        <div className="admin-chip-editor">
            {items.length === 0 ? (
                emptyText && <p className="admin-chip-empty">{emptyText}</p>
            ) : (
                <ul className="admin-chips">
                    {items.map((item) => (
                        <li key={item} className="admin-chip">
                            {format(item)}
                            <button type="button" onClick={() => onChange(items.filter((i) => i !== item))} aria-label={`Quitar ${format(item)}`}>
                                ✕
                            </button>
                        </li>
                    ))}
                </ul>
            )}
            <form
                className="admin-chip-add"
                onSubmit={(e) => {
                    e.preventDefault();
                    add();
                }}
            >
                <Input
                    type="text"
                    placeholder={placeholder}
                    aria-label={inputLabel}
                    aria-invalid={error ? true : undefined}
                    value={draft}
                    onChange={(e) => {
                        setDraft(e.target.value);
                        setError('');
                    }}
                />
                <Button variant="outline" type="submit">
                    {addLabel}
                </Button>
            </form>
            {error && (
                <p className="modal-error-text" role="alert">
                    {error}
                </p>
            )}
        </div>
    );
}
