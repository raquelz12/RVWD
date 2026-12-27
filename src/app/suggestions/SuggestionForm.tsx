'use client';

import { useState } from 'react';
import Button from '../../../components/Button/Button';
import Input from '../../../components/Input/Input';
import TextArea from '../../../components/TextArea/TextArea';
import Select from '../../../components/Select/Select';
import { sendInboxMessage } from '../actions/inbox';
import { CATEGORIES, INBOX_EMAIL_MAX, INBOX_MESSAGE_MAX } from '../lib/inbox';
import { tryAction } from '@/lib/tryAction';
import { useCurrentUser } from '@/lib/useCurrentUser';

export default function SuggestionForm() {
    const [sugerencia, setSugerencia] = useState('');
    // Con sesión sale el de la cuenta, y se puede cambiar (null: sin tocar)
    const { user } = useCurrentUser();
    const [typedEmail, setEmail] = useState<string | null>(null);
    const email = typedEmail ?? user?.email ?? '';
    const [website, setWebsite] = useState('');
    const [categoria, setCategoria] = useState('');
    // El aviso de enviado se queda hasta que se vuelve a escribir
    const [sent, setSent] = useState(false);
    const [error, setError] = useState('');
    const [pending, setPending] = useState(false);

    const canSubmit = !pending && Boolean(email.trim() && categoria && sugerencia.trim());

    // Cualquier cambio en un campo quita el aviso de enviado
    const edit = <T,>(setter: (value: T) => void) => (value: T) => {
        setter(value);
        setSent(false);
        setError('');
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!canSubmit) return;
        setPending(true);
        setError('');
        const result = await tryAction(sendInboxMessage({ type: 'sugerencia', email, category: categoria, message: sugerencia, website }));
        setPending(false);
        if (result.error) {
            setError(result.error);
            return;
        }
        setSugerencia('');
        setEmail(null);
        setCategoria('');
        setSent(true);
    };

    return (
        <form onSubmit={handleSubmit} className="form-page-form">
            <div className="form-group">
                <label htmlFor="suggestion-email" className="form-label">Email*</label>
                <Input
                    id="suggestion-email"
                    type="email"
                    autoComplete="email"
                    aria-required="true"
                    placeholder="email@email.com"
                    value={email}
                    maxLength={INBOX_EMAIL_MAX}
                    onChange={(e) => edit(setEmail)(e.target.value)}
                />
            </div>
            <div className="form-group">
                <span id="suggestion-category-label" className="form-label">Categoría*</span>
                <Select
                    labelledBy="suggestion-category-label"
                    options={CATEGORIES.sugerencia}
                    value={categoria}
                    onChange={edit(setCategoria)}
                    placeholder="Selecciona una categoría"
                />
            </div>
            <div className="form-group">
                <label htmlFor="suggestion-text" className="form-label">Escribe tu sugerencia*</label>
                <TextArea
                    id="suggestion-text"
                    aria-required="true"
                    placeholder="Cuéntanos de qué trata tu sugerencia de forma breve..."
                    value={sugerencia}
                    maxLength={INBOX_MESSAGE_MAX}
                    onChange={(e) => edit(setSugerencia)(e.target.value)}
                />
            </div>
            {/* Trampa para robots: las personas no lo ven. */}
            <div className="form-trap" aria-hidden="true">
                <label htmlFor="suggestion-website">Página web</label>
                <input id="suggestion-website" name="website" type="text" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
            </div>
            <p className="terms-conditions">
                Al enviar esta sugerencia, aceptas las <a href="/legal" target="_blank" rel="noopener noreferrer" className="inline-link">condiciones de uso</a> y la <a href="/privacy" target="_blank" rel="noopener noreferrer" className="inline-link">política de privacidad</a>.
            </p>
            <p className="required-fields-note">* Campos obligatorios</p>
            <Button type="submit" className="form-page-submit" disabled={!canSubmit}>{pending ? 'Enviando…' : 'Enviar sugerencia'}</Button>
            {error && <p className="form-error" role="alert">{error}</p>}
            {/* Siempre en el DOM: los lectores de pantalla solo anuncian cambios en una región que ya existía */}
            <div role="status">
                {sent && (
                    <p className="success-message">
                        ¡Gracias por tu sugerencia! Las revisamos cada semana{user ? ' y te avisaremos en tus notificaciones cuando cambie de estado' : ''}.
                    </p>
                )}
            </div>
        </form>
    );
}
