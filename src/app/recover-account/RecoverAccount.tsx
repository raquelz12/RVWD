'use client';

import { useState } from 'react';
import Button from '../../../components/Button/Button';
import { tryAction } from '@/lib/tryAction';
import { useLogout } from '@/lib/useLogout';
import { recoverAccount, requestRecovery } from './actions';

interface RecoverAccountProps {
    username: string;
    /** A donde se manda el enlace; null si la web no puede mandar correos y se recupera al momento */
    email: string | null;
    deletedOn: string;
}

export default function RecoverAccount({ username, email, deletedOn }: RecoverAccountProps) {
    const [sent, setSent] = useState(false);
    const [pending, setPending] = useState(false);
    const [error, setError] = useState('');
    const { logout, label: logoutLabel, pending: loggingOut } = useLogout();

    const recover = async () => {
        setPending(true);
        setError('');
        const result = await tryAction(email ? requestRecovery() : recoverAccount());
        if (result.error) {
            setPending(false);
            setError(result.error);
            return;
        }
        if (email) {
            setPending(false);
            setSent(true);
            return;
        }
        // Carga completa y no router.push: lo precargado con la cuenta cerrada son redirecciones a esta página
        window.location.assign('/feed');
    };

    return (
        <>
            <h1 className="page-title">Tu cuenta se eliminará el {deletedOn}</h1>
            <p className="status-description">
                Has pedido eliminar <strong className="recover-username">@{username}</strong>. Hasta ese día puedes recuperarla y todo volverá a estar como antes.
            </p>
            {/* Siempre en el DOM: los lectores de pantalla solo anuncian cambios en una región que ya existía */}
            <div role="status">
                {sent && (
                    <p className="success-message">
                        <span>
                            Te hemos enviado un enlace a <strong className="recover-username">{email}</strong>. Ábrelo para recuperar tu cuenta. Caduca en 1 hora; si no lo ves, mira en spam.
                        </span>
                    </p>
                )}
            </div>
            {error && <p className="form-error" role="alert">{error}</p>}
            <div className="recover-actions">
                <Button onClick={recover} disabled={pending || loggingOut}>
                    {email ? (pending ? 'Enviando…' : sent ? 'Enviar otro enlace' : 'Recuperar mi cuenta') : (pending ? 'Recuperando…' : 'Recuperar mi cuenta')}
                </Button>
                <Button variant="text" onClick={logout} disabled={pending || loggingOut}>{logoutLabel}</Button>
            </div>
        </>
    );
}
