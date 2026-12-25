'use client';

import { useState } from 'react';
import { setFav } from '@/app/actions/favs';
import { tryAction } from '@/lib/tryAction';
import type { FavType } from '@/types/music';
import { useModal } from '@/context/ModalContext';
import './FavButton.css';

interface FavButtonProps {
    /** Qué se guarda. TODO: sin él solo cambia en pantalla (comentarios y feed, hasta que sean reales) */
    target?: { type: FavType; id: string };
    /** Número de favoritos; si no se pasa, solo se ve la estrella */
    count?: number;
    /** Si ya está en favoritos al cargar */
    initialFaved?: boolean;
    /** Qué se marca, para lectores de pantalla (p. ej. "esta RVW", "el álbum") */
    itemLabel?: string;
    className?: string;
}

export default function FavButton({ target, count, initialFaved = false, itemLabel, className = '' }: FavButtonProps) {
    const { requireLogin } = useModal();
    // Lo que ha pulsado; hasta entonces, lo guardado
    const [clicked, setClicked] = useState<boolean | null>(null);
    const faved = clicked ?? initialFaved;

    // El contador refleja el clic propio sin esperar al servidor
    const shownCount = count === undefined ? undefined : count + (faved === initialFaved ? 0 : faved ? 1 : -1);
    const action = faved ? 'Quitar de favoritos' : 'Añadir a favoritos';

    const handleClick = (e: React.MouseEvent) => {
        // Puede estar dentro de una tarjeta clicable o de un enlace: el clic es solo para la estrella
        e.preventDefault();
        e.stopPropagation();
        requireLogin(() => {
            const next = !faved;
            setClicked(next);
            if (!target) return;
            // Si no se puede guardar, la estrella vuelve a como estaba
            tryAction(setFav(target.type, target.id, next)).then(({ error }) => {
                if (error) setClicked(!next);
            });
        });
    };

    return (
        <button
            type="button"
            className={`fav-button ${faved ? 'is-faved' : ''} ${className}`}
            aria-pressed={faved}
            aria-label={itemLabel ? `${action}: ${itemLabel}` : action}
            onClick={handleClick}
        >
            {shownCount !== undefined && <span className="fav-count">{shownCount}</span>}
            <span className="fav-icon" aria-hidden="true" />
        </button>
    );
}
