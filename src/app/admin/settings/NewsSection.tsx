'use client';

import { useState } from 'react';
import Button from '../../../../components/Button/Button';
import Input from '../../../../components/Input/Input';
import TextArea from '../../../../components/TextArea/TextArea';
import { formatDate } from '@/app/lib/adminFilters';
import { NEWS_BODY_MAX, NEWS_SHOWN, NEWS_TITLE_MAX, type NewsItem } from '@/app/lib/news';
import AdminDialog from '../AdminDialog';
import { useAdminAction } from '../useAdminAction';
import { deleteNews, saveNews } from './actions';

/** Las novedades que salen en Descubrir y en Sugerencias */
export default function NewsSection({ news, notify }: { news: NewsItem[]; notify: (message: string) => void }) {
    const [editing, setEditing] = useState<Omit<NewsItem, 'id' | 'date'> & { id: string | null } | null>(null);
    const [toDelete, setToDelete] = useState<NewsItem | null>(null);
    const { run, pending, error, setError } = useAdminAction();

    const open = (item?: NewsItem) => {
        setEditing(item ?? { id: null, title: '', body: '', fromSuggestion: false });
        setError('');
    };

    const save = () => {
        if (!editing) return;
        const { id, ...input } = editing;
        if (!input.title.trim() || !input.body.trim()) return setError('Pon un título y el texto.');
        run(() => saveNews(id, input), () => {
            setEditing(null);
            notify(id ? 'Novedad guardada' : 'Novedad publicada');
        });
    };

    return (
        <>
            <div className="settings-block">
                <div className="settings-block-head">
                    <div>
                        <span className="settings-option-label">Novedades de la web</span>
                        <span className="settings-option-description">
                            Las {NEWS_SHOWN} últimas salen en Descubrir. Las que vienen de una sugerencia, también en la página de Sugerencias.
                        </span>
                    </div>
                    <Button variant="outline" className="admin-block-btn" onClick={() => open()}>
                        Nueva novedad
                    </Button>
                </div>
                {news.length === 0 ? (
                    <p className="admin-chip-empty">Todavía no hay novedades.</p>
                ) : (
                    <ul className="admin-templates">
                        {news.map((item) => (
                            <li key={item.id} className="admin-template">
                                <span className="admin-template-text">
                                    <span className="admin-template-label">{item.title}</span>
                                    <span className="admin-template-preview">
                                        {formatDate(item.date)}{item.fromSuggestion && ' · Gracias a una sugerencia'} · {item.body}
                                    </span>
                                </span>
                                <span className="admin-template-actions">
                                    <button type="button" className="admin-text-btn" onClick={() => open(item)} aria-label={`Editar «${item.title}»`}>
                                        Editar
                                    </button>
                                    <button
                                        type="button"
                                        className="admin-text-btn danger"
                                        onClick={() => { setToDelete(item); setError(''); }}
                                        aria-label={`Borrar «${item.title}»`}
                                    >
                                        Borrar
                                    </button>
                                </span>
                            </li>
                        ))}
                    </ul>
                )}
            </div>

            {/* Montados solo con datos: su contenido lee editing / toDelete */}
            {editing && (
                <AdminDialog
                    isOpen
                    title={editing.id ? 'Editar novedad' : 'Nueva novedad'}
                    confirmLabel={editing.id ? 'Guardar' : 'Publicar'}
                    error={error}
                    pending={pending}
                    onClose={() => setEditing(null)}
                    onConfirm={save}
                >
                    <div className="modal-field">
                        <label htmlFor="admin-news-title" className="admin-dialog-label">Título</label>
                        <Input
                            id="admin-news-title"
                            type="text"
                            maxLength={NEWS_TITLE_MAX}
                            aria-invalid={error && !editing.title.trim() ? true : undefined}
                            value={editing.title}
                            onChange={(e) => { setEditing({ ...editing, title: e.target.value }); setError(''); }}
                        />
                    </div>
                    <div className="modal-field">
                        <label htmlFor="admin-news-body" className="admin-dialog-label">Texto</label>
                        <TextArea
                            id="admin-news-body"
                            maxLength={NEWS_BODY_MAX}
                            aria-invalid={error && !editing.body.trim() ? true : undefined}
                            value={editing.body}
                            onChange={(e) => { setEditing({ ...editing, body: e.target.value }); setError(''); }}
                            rows={4}
                        />
                    </div>
                    <label className="modal-checkbox">
                        <input
                            type="checkbox"
                            checked={editing.fromSuggestion}
                            onChange={(e) => setEditing({ ...editing, fromSuggestion: e.target.checked })}
                        />
                        <span>Es gracias a una sugerencia.</span>
                    </label>
                </AdminDialog>
            )}
            {toDelete && (
                <AdminDialog
                    isOpen
                    title="¿Borrar esta novedad?"
                    text={<>«{toDelete.title}» dejará de verse en la web.</>}
                    confirmLabel="Borrar"
                    danger
                    error={error}
                    pending={pending}
                    onClose={() => setToDelete(null)}
                    onConfirm={() => run(() => deleteNews(toDelete.id), () => { setToDelete(null); notify('Novedad borrada'); })}
                />
            )}
        </>
    );
}
