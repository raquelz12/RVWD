'use client';

import Link from 'next/link';
import { useModal } from '@/context/ModalContext';
import Button from '../Button/Button';
import Rvw from '../Rvw/Rvw';

/** Lo que se ve en una pestaña del feed cuando no hay nada que enseñar */
export default function FeedEmpty() {
    const { openAdd } = useModal();
    return (
        <div className="feed-empty">
            <h2 className="section-title">Todavía no hay nada por aquí</h2>
            <p className="feed-empty-text">Sigue a gente y a artistas para ver sus <Rvw>RVWS</Rvw>, o escribe la tuya.</p>
            <div className="feed-empty-actions">
                <Button type="button" onClick={() => openAdd()}><span>Escribir una <Rvw>RVW</Rvw></span></Button>
                <Link href="/search" className="custom-button outline feed-link-button">Buscar</Link>
            </div>
        </div>
    );
}
