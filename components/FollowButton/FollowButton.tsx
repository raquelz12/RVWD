'use client';

// Botón Seguir / Solicitado / Siguiendo de un usuario. Lo usan el perfil público y las listas de seguidores

import './FollowButton.css';
import Button from '../Button/Button';
import type { FollowState, FollowTarget } from '@/app/lib/users';
import { useFollow } from './useFollow';

const FOLLOW_LABEL: Record<FollowState, string> = {
    no: 'Seguir',
    solicitado: 'Solicitado',
    siguiendo: 'Siguiendo',
};

/** Texto para lectores de pantalla, con el @usuario (en una lista hay muchos botones iguales) */
const FOLLOW_ARIA: Record<FollowState, (username: string) => string> = {
    no: (u) => `Seguir a ${u}`,
    solicitado: (u) => `Solicitado seguir a ${u}`,
    siguiendo: (u) => `Siguiendo a ${u}`,
};

export default function FollowButton({ user, className = '' }: { user: FollowTarget; className?: string }) {
    const { state, toggle, error, confirmation } = useFollow(user);
    return (
        <>
            <Button
                type="button"
                variant={state === 'no' ? 'primary' : 'outline'}
                className={`follow-button ${className}`.trim()}
                aria-pressed={state !== 'no'}
                aria-label={FOLLOW_ARIA[state](user.username)}
                onClick={toggle}
            >
                {FOLLOW_LABEL[state]}
            </Button>
            {error && <p className="follow-button-error" role="alert">{error}</p>}
            {confirmation}
        </>
    );
}
