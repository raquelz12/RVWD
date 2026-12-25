'use client';

// Seguir a alguien: cambia al momento y, si no se puede guardar, vuelve a lo de antes.
// Lo usan FollowButton y los menús ⋮ de las RVWs. Quien lo usa tiene que pintar `confirmation`

import { useId, useOptimistic, useState, useTransition } from 'react';
import { followUser, unfollowUser } from '@/app/actions/follows';
import type { FollowState, FollowTarget } from '@/app/lib/users';
import { useModal } from '@/context/ModalContext';
import { tryAction } from '@/lib/tryAction';
import Button from '../Button/Button';
import Modal from '../Modal/Modal';
import Rvw from '../Rvw/Rvw';
import './FollowButton.css';

export function useFollow(target: FollowTarget | null) {
    const { requireLogin } = useModal();
    const [state, setState] = useOptimistic<FollowState>(target?.follow ?? 'no');
    const [, startSaving] = useTransition();
    const [error, setError] = useState('');
    const [confirming, setConfirming] = useState(false);
    const titleId = useId();

    const save = (next: FollowState) => startSaving(async () => {
        if (!target) return;
        setError('');
        setState(next);
        const result = await tryAction(next === 'no' ? unfollowUser(target.id) : followUser(target.id));
        if (result.error) setError(result.error);
    });

    // Pública: seguir / dejar de seguir. Privada: pedirlo, cancelar la petición o dejar de seguir
    const toggle = () => requireLogin(() => {
        if (!target) return;
        // En una privada, dejar de seguir oculta su contenido y volver exige otra solicitud: se pregunta antes
        if (target.isPrivate && state === 'siguiendo') setConfirming(true);
        else if (state !== 'no') save('no');
        else save(target.isPrivate ? 'solicitado' : 'siguiendo');
    });

    const confirmation = target && (
        <Modal isOpen={confirming} onClose={() => setConfirming(false)} labelledBy={titleId}>
            <div className="follow-button-modal">
                <div className="follow-button-modal-header">
                    <h2 className="section-title" id={titleId}>¿Dejar de seguir a {target.username}?</h2>
                    <p className="follow-button-modal-text">
                        Su cuenta es privada: dejarás de ver sus canciones favoritas y sus <Rvw>RVWS</Rvw>, y para volver a seguirle tendrás que enviarle otra solicitud.
                    </p>
                </div>
                <div className="follow-button-modal-actions">
                    <Button type="button" variant="text" onClick={() => setConfirming(false)}>
                        Cancelar
                    </Button>
                    <Button
                        type="button"
                        variant="danger"
                        onClick={() => {
                            setConfirming(false);
                            save('no');
                        }}
                    >
                        Dejar de seguir
                    </Button>
                </div>
            </div>
        </Modal>
    );

    return { state, toggle, error, confirmation };
}

/** El texto de la opción en un menú ⋮ */
export const followMenuLabel = (state: FollowState, username: string) =>
    ({ no: `Seguir a ${username}`, solicitado: `Cancelar la solicitud a ${username}`, siguiendo: `Dejar de seguir a ${username}` })[state];
