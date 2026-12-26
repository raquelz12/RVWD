'use client';

import { useOptimistic, useState, useTransition } from 'react';
import { setArtistFollow } from '@/app/actions/follows';
import { useModal } from '@/context/ModalContext';
import { tryAction } from '@/lib/tryAction';
import Button from '../Button/Button';

/** "Seguir" en la tarjeta de un artista que aún no sigues. Cambia al momento y, si no se puede guardar, vuelve a lo de antes */
export default function FollowArtistButton({ artistId, name }: { artistId: string; name: string }) {
    const { requireLogin } = useModal();
    const [followed, setFollowed] = useOptimistic(false);
    const [isSaving, startSaving] = useTransition();
    const [error, setError] = useState('');

    const follow = () => requireLogin(() => startSaving(async () => {
        setError('');
        setFollowed(true);
        const result = await tryAction(setArtistFollow(artistId, true));
        if (result.error) setError(result.error);
    }));

    return (
        <>
            <Button
                type="button"
                variant={followed ? 'outline' : 'primary'}
                className="follow-button"
                aria-label={followed ? `Siguiendo a ${name}` : `Seguir a ${name}`}
                disabled={isSaving}
                onClick={follow}
            >
                {followed ? 'Siguiendo' : 'Seguir'}
            </Button>
            {error && <p className="follow-button-error" role="alert">{error}</p>}
        </>
    );
}
