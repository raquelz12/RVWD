'use client';

import { useState } from 'react';
import Button from '../../../components/Button/Button';
import { tryAction } from '@/lib/tryAction';
import { useLogout } from '@/lib/useLogout';
import { recoverAccount } from './actions';

export default function RecoverAccount({ username, deletedOn }: { username: string; deletedOn: string }) {
    const [pending, setPending] = useState(false);
    const [error, setError] = useState('');
    const { logout, label: logoutLabel, pending: loggingOut } = useLogout();

    const recover = async () => {
        setPending(true);
        setError('');
        const result = await tryAction(recoverAccount());
        if (result.error) {
            setPending(false);
            setError(result.error);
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
            {error && <p className="form-error" role="alert">{error}</p>}
            <div className="recover-actions">
                <Button onClick={recover} disabled={pending || loggingOut}>
                    {pending ? 'Recuperando…' : 'Recuperar mi cuenta'}
                </Button>
                <Button variant="text" onClick={logout} disabled={pending || loggingOut}>{logoutLabel}</Button>
            </div>
        </>
    );
}
