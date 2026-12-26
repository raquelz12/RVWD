'use client';

import { useState } from 'react';
import Button from '../../../components/Button/Button';
import { tryAction } from '@/lib/tryAction';
import { confirmRecovery } from './actions';

/** Con un botón y no al abrir el enlace: algunos programas de correo abren los enlaces por su cuenta para revisarlos */
export default function RecoverLink({ token, username }: { token: string; username: string }) {
    const [pending, setPending] = useState(false);
    const [error, setError] = useState('');

    const recover = async () => {
        setPending(true);
        setError('');
        const result = await tryAction(confirmRecovery(token));
        if (result.error) {
            setPending(false);
            setError(result.error);
            return;
        }
        // Carga completa: lo precargado con la cuenta cerrada son redirecciones. Sin sesión, /feed lleva a iniciarla
        window.location.assign('/feed');
    };

    return (
        <>
            <h1 className="page-title">Recupera tu cuenta</h1>
            <p className="status-description">
                <strong style={{ overflowWrap: 'anywhere' }}>@{username}</strong> volverá a estar como antes de eliminarla.
            </p>
            {error && <p className="form-error" role="alert">{error}</p>}
            <Button className="status-action" onClick={recover} disabled={pending}>{pending ? 'Recuperando…' : 'Recuperar mi cuenta'}</Button>
        </>
    );
}
