'use client';

import { useId, useState } from 'react';
import type { PictureCredit as Credit } from '@/db/schema/catalog';
import './PictureCredit.css';

/**
 * Autor y licencia de una foto de Wikimedia (sus licencias lo piden). Va dentro del contenedor de la foto, que
 * necesita la clase .has-credit: salen al dejar el ratón encima un segundo o, sin ratón, al pulsar el icono
 */
export default function PictureCredit({ credit }: { credit: Credit }) {
    const [isOpen, setIsOpen] = useState(false);
    const id = useId();

    return (
        <div
            className={`picture-credit ${isOpen ? 'is-open' : ''}`}
            onKeyDown={(e) => { if (e.key === 'Escape') setIsOpen(false); }}
        >
            <button
                type="button"
                className="picture-credit-button"
                aria-label="Créditos de la foto"
                aria-expanded={isOpen}
                aria-controls={id}
                onClick={() => setIsOpen(!isOpen)}
            >
                <span className="picture-credit-icon" aria-hidden="true" />
            </button>
            <p id={id} className="picture-credit-text">
                Foto: <a href={credit.sourceUrl} target="_blank" rel="noopener noreferrer">{credit.author}</a>
                {' · '}
                {credit.licenseUrl ? (
                    <a href={credit.licenseUrl} target="_blank" rel="noopener noreferrer">{credit.license}</a>
                ) : (
                    credit.license
                )}
            </p>
        </div>
    );
}
