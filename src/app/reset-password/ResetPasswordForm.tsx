'use client';

import { useEffect, useRef, useState } from 'react';
import Button from '../../../components/Button/Button';
import Input from '../../../components/Input/Input';
import { useModal } from '@/context/ModalContext';
import { authClient, tryAuth } from '@/lib/auth-client';
import { authErrorMessage } from '../lib/authErrors';
import { CONTACT_EMAIL } from '../lib/siteSettings';
import {
    newPasswordError,
    PASSWORD_MIN_LENGTH,
    RESET_LINK_DURATION,
} from '../lib/passwordReset';

/** token: el del enlace del correo, o null si el enlace ya no vale */
export default function ResetPasswordForm({ token }: { token: string | null }) {
    const { openModal } = useModal();
    const [password, setPassword] = useState('');
    const [repeat, setRepeat] = useState('');
    const [error, setError] = useState('');
    // El campo que falla (en rojo); null si el error no es de un campo
    const [errorField, setErrorField] = useState<'new' | 'repeat' | null>(null);
    const [pending, setPending] = useState(false);
    // El enlace puede caducar o usarse en otra pestaña con el formulario ya abierto
    const [linkExpired, setLinkExpired] = useState(false);
    const [saved, setSaved] = useState(false);
    const titleRef = useRef<HTMLHeadingElement>(null);

    // Al guardar desaparece el formulario (y el botón con el foco): el foco pasa al título nuevo
    useEffect(() => {
        if (saved) titleRef.current?.focus();
    }, [saved]);

    const help = (
        <p className="status-helper-text">
            ¿Sigues sin poder entrar? Escríbenos a <a href={`mailto:${CONTACT_EMAIL}`} className="inline-link">{CONTACT_EMAIL}</a>.
        </p>
    );

    if (token === null || linkExpired) {
        return (
            <>
                <h1 className="page-title">Este enlace ya no vale</h1>
                <p className="status-description">
                    Los enlaces para cambiar la contraseña duran {RESET_LINK_DURATION} y solo se pueden usar una vez. Pide uno nuevo y ábrelo desde el último correo que te enviemos.
                </p>
                <Button type="button" className="status-action" onClick={() => openModal('forgot')}>
                    Pedir un enlace nuevo
                </Button>
                {help}
            </>
        );
    }

    if (saved) {
        return (
            <>
                <h1 ref={titleRef} className="page-title status-focus-title" tabIndex={-1}>Contraseña cambiada</h1>
                <p className="status-description">Ya puedes iniciar sesión con tu contraseña nueva.</p>
                <Button type="button" className="status-action" onClick={() => openModal('login')}>
                    Iniciar sesión
                </Button>
            </>
        );
    }

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const message = newPasswordError(password, repeat);
        if (message) {
            setError(message);
            setErrorField(password.length < PASSWORD_MIN_LENGTH ? 'new' : 'repeat');
            return;
        }
        setPending(true);
        const { error: saveError } = await tryAuth(authClient.resetPassword({ newPassword: password, token }));
        setPending(false);
        if (saveError) {
            const { code } = saveError;
            if (code === 'INVALID_TOKEN') setLinkExpired(true);
            setError(authErrorMessage(saveError));
            setErrorField(code === 'PASSWORD_TOO_LONG' ? 'new' : null);
            return;
        }
        setPassword('');
        setRepeat('');
        setSaved(true);
    };

    const edit = (setter: (value: string) => void) => (e: React.ChangeEvent<HTMLInputElement>) => {
        setter(e.target.value);
        setError('');
        setErrorField(null);
    };

    return (
        <>
            <h1 className="page-title">Crea una contraseña nueva</h1>
            <p className="status-description">Elige una contraseña que no uses en otras webs.</p>
            <form onSubmit={handleSubmit} className="reset-password-form" noValidate>
                <div className="reset-password-field">
                    <label htmlFor="reset-password-new" className="form-label">Nueva contraseña*</label>
                    <Input
                        id="reset-password-new"
                        type="password"
                        autoComplete="new-password"
                        aria-required="true"
                        aria-describedby={error ? 'reset-password-hint reset-password-error' : 'reset-password-hint'}
                        aria-invalid={errorField === 'new' ? true : undefined}
                        value={password}
                        onChange={edit(setPassword)}
                        placeholder="••••••••"
                    />
                    <p id="reset-password-hint" className="reset-password-hint">Mínimo {PASSWORD_MIN_LENGTH} caracteres</p>
                </div>
                <div className="reset-password-field">
                    <label htmlFor="reset-password-repeat" className="form-label">Repite la contraseña*</label>
                    <Input
                        id="reset-password-repeat"
                        type="password"
                        autoComplete="new-password"
                        aria-required="true"
                        aria-describedby={error ? 'reset-password-error' : undefined}
                        aria-invalid={errorField === 'repeat' ? true : undefined}
                        value={repeat}
                        onChange={edit(setRepeat)}
                        placeholder="••••••••"
                    />
                </div>
                {error && (
                    <p id="reset-password-error" className="form-error" role="alert">
                        {error}
                    </p>
                )}
                <p className="required-fields-note">* Campos obligatorios</p>
                <Button type="submit" className="status-action" disabled={pending}>
                    {pending ? 'Guardando…' : 'Guardar contraseña'}
                </Button>
            </form>
            {help}
        </>
    );
}
