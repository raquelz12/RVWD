'use client';

import { useModal } from '@/context/ModalContext';
import Button from '../Button/Button';

/** Los botones de la portada, que abren el registro y el login */
export default function HomeActions() {
    const { openModal } = useModal();
    return (
        <div className="head-actions">
            <Button type="button" variant="primary" onClick={() => openModal('register')}>
                Empieza aquí
            </Button>
            <Button type="button" variant="outline" onClick={() => openModal('login')}>
                Inicia sesión
            </Button>
        </div>
    );
}
