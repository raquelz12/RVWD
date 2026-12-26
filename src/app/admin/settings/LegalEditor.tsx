'use client';

import { useState } from 'react';
import Button from '../../../../components/Button/Button';
import Input from '../../../../components/Input/Input';
import Modal from '../../../../components/Modal/Modal';
import TextArea from '../../../../components/TextArea/TextArea';
import { formatDate } from '@/app/lib/adminFilters';
import { LEGAL_BODY_MAX, LEGAL_DOCS, LEGAL_INTRO_MAX, LEGAL_TITLE_MAX, type LegalDoc, type LegalSection } from '@/app/lib/legalDocs';
import { useAdminAction } from '../useAdminAction';
import { publishLegalDoc } from './actions';

interface Props {
    doc: LegalDoc;
    /** Día del último cambio, YYYY-MM-DD */
    updatedOn: string;
    onClose: () => void;
    onPublished: (notified: boolean) => void;
}

// Editor de un texto legal: introducción y apartados (título + texto) de cada parte de la página,
// que se pueden reordenar, añadir y quitar. Se monta al abrirse.
// Va en components/Modal (foco, scroll bloqueado, teclado del móvil) con un panel más ancho
export default function LegalEditor({ doc, updatedOn, onClose, onPublished }: Props) {
    const { title, href, groups, note } = LEGAL_DOCS[doc.id];
    const [intro, setIntro] = useState(doc.intro);
    // En el orden de la página: los de cada parte, seguidos
    const [sections, setSections] = useState<LegalSection[]>(doc.sections);
    const [notifyUsers, setNotifyUsers] = useState(false);
    const { run, pending, error, setError } = useAdminAction();
    const [confirmDiscard, setConfirmDiscard] = useState(false);

    const isDirty = intro !== doc.intro || JSON.stringify(sections) !== JSON.stringify(doc.sections);

    // Cerrar (✕, Escape, fondo o Cancelar) con cambios sin publicar pide confirmación
    const requestClose = () => {
        if (isDirty) setConfirmDiscard(true);
        else onClose();
    };

    const updateSection = (id: string, changes: Partial<LegalSection>) => {
        setSections((prev) => prev.map((s) => (s.id === id ? { ...s, ...changes } : s)));
        setError('');
    };

    /** Cambia su sitio por el del vecino, que es de la misma parte */
    const swap = (id: string, neighborId: string) => {
        setSections((prev) => prev.map((s) => (s.id === id ? prev.find((o) => o.id === neighborId)! : s.id === neighborId ? prev.find((o) => o.id === id)! : s)));
    };

    const addSection = (group: string) => {
        const id = `new-${crypto.randomUUID()}`;
        setSections((prev) => groups.flatMap((g) => [
            ...prev.filter((s) => s.group === g.id),
            ...(g.id === group ? [{ id, group, title: '', body: '' }] : []),
        ]));
        setError('');
        // el nuevo apartado queda al final de su parte: se va hasta él
        setTimeout(() => {
            const input = document.getElementById(`legal-title-${id}`);
            input?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            input?.focus({ preventScroll: true });
        }, 0);
    };

    // El primer apartado al que le falta algo (-1 si están todos completos)
    const incomplete = sections.findIndex((s) => !s.title.trim() || !s.body.trim());

    const handlePublish = () => {
        if (sections.length === 0) {
            setError('Añade al menos un apartado.');
            return;
        }
        if (incomplete !== -1) {
            setError('Hay un apartado al que le falta el título o el texto.');
            document.getElementById(`legal-title-${sections[incomplete].id}`)?.focus();
            return;
        }
        run(() => publishLegalDoc({ id: doc.id, updatedAt: doc.updatedAt, intro, sections }, notifyUsers), () => onPublished(notifyUsers));
    };

    return (
        <Modal isOpen onClose={requestClose} labelledBy="legal-edit-title" className="admin-legal-editor">
            <div className="admin-dialog">
                <div className="admin-dialog-header">
                    <h2 className="section-title" id="legal-edit-title">{title}</h2>
                    <p className="admin-dialog-text">
                        Última actualización: {formatDate(updatedOn)} ·{' '}
                        <a href={href} target="_blank" rel="noopener noreferrer" className="admin-text-btn">
                            Ver página ↗
                        </a>
                    </p>
                </div>

                <div className="modal-field">
                    <label htmlFor="legal-edit-intro" className="admin-dialog-label">Introducción</label>
                    <TextArea id="legal-edit-intro" value={intro} maxLength={LEGAL_INTRO_MAX} onChange={(e) => setIntro(e.target.value)} rows={3} />
                </div>

                <p className="legal-edit-hint">
                    Cada línea es un párrafo. Empiézala con «- » para hacer una lista o escribe «| dato | dato |» para una tabla.
                    También valen **negrita** y [un enlace](/rules).
                </p>
                {note && <p className="legal-edit-hint">{note}</p>}

                {groups.map((group) => {
                    const list = sections.filter((s) => s.group === group.id);
                    return (
                        <section key={group.id} className="legal-edit-group" aria-label={group.label}>
                            {groups.length > 1 && <h3 className="block-title">{group.label}</h3>}
                            <ol className="legal-edit-sections">
                                {list.map((section, i) => (
                                <li key={section.id} className="legal-edit-section">
                                    <div className="legal-edit-section-head">
                                        <span className="legal-edit-number" aria-hidden="true">{i + 1}</span>
                                        <Input
                                            id={`legal-title-${section.id}`}
                                            type="text"
                                            maxLength={LEGAL_TITLE_MAX}
                                            className="legal-edit-title"
                                            value={section.title}
                                            onChange={(e) => updateSection(section.id, { title: e.target.value })}
                                            placeholder="Título del apartado"
                                            aria-label={`Título del apartado ${i + 1}`}
                                            aria-invalid={error && section === sections[incomplete] && !section.title.trim() ? true : undefined}
                                        />
                                        <span className="legal-edit-tools">
                                            <button type="button" onClick={() => swap(section.id, list[i - 1].id)} disabled={i === 0} aria-label={`Subir el apartado ${i + 1}`}>
                                                ↑
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => swap(section.id, list[i + 1].id)}
                                                disabled={i === list.length - 1}
                                                aria-label={`Bajar el apartado ${i + 1}`}
                                            >
                                                ↓
                                            </button>
                                            <button
                                                type="button"
                                                className="danger"
                                                onClick={() => {
                                                    setSections((prev) => prev.filter((s) => s.id !== section.id));
                                                    setError('');
                                                }}
                                                aria-label={`Quitar el apartado ${section.title || i + 1}`}
                                            >
                                                ✕
                                            </button>
                                        </span>
                                    </div>
                                    <TextArea
                                        maxLength={LEGAL_BODY_MAX}
                                        value={section.body}
                                        onChange={(e) => updateSection(section.id, { body: e.target.value })}
                                        rows={Math.min(10, Math.max(3, section.body.split('\n').length + 1))}
                                        placeholder="Texto del apartado..."
                                        aria-label={`Texto del apartado ${i + 1}`}
                                        aria-invalid={error && section === sections[incomplete] && !section.body.trim() ? true : undefined}
                                    />
                                </li>
                                ))}
                            </ol>
                            <Button type="button" variant="outline" className="legal-edit-add" onClick={() => addSection(group.id)}>
                                + Añadir apartado
                            </Button>
                        </section>
                    );
                })}

                {/* Pegado abajo: Publicar y el aviso de descartar se ven aunque el texto sea largo */}
                <div className="legal-edit-footer">
                    {confirmDiscard ? (
                        <div className="legal-edit-discard" role="alert">
                            <span>Tienes cambios sin publicar. ¿Quieres descartarlos?</span>
                            <div className="modal-actions-row">
                                <Button type="button" variant="text" onClick={() => setConfirmDiscard(false)}>
                                    Seguir editando
                                </Button>
                                <Button type="button" variant="danger" onClick={onClose}>
                                    Descartar cambios
                                </Button>
                            </div>
                        </div>
                    ) : (
                        <>
                            <label className="modal-checkbox">
                                <input type="checkbox" checked={notifyUsers} onChange={(e) => setNotifyUsers(e.target.checked)} />
                                <span>
                                    Avisar a los usuarios del cambio.
                                    <span className="legal-edit-note"> Si el cambio es importante, hay que avisar antes de aplicarlo.</span>
                                </span>
                            </label>
                            {error && (
                                <p className="admin-dialog-error" role="alert">
                                    {error}
                                </p>
                            )}
                            <div className="modal-actions-row">
                                <Button type="button" variant="text" onClick={requestClose}>
                                    Cancelar
                                </Button>
                                <Button type="button" variant="primary" onClick={handlePublish} disabled={!isDirty || pending}>
                                    {pending ? 'Publicando…' : 'Publicar cambios'}
                                </Button>
                            </div>
                        </>
                    )}
                </div>
            </div>
        </Modal>
    );
}
