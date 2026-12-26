'use client';

import Link from 'next/link';
import { useListParams } from './useListParams';

/** Aviso de que el listado solo enseña lo de un contenido, con la ✕ para quitarlo */
export default function FilterChip({ param, text, linkText, href }: { param: string; text: string; linkText: string; href: string }) {
    const { setParams } = useListParams();
    return (
        <div className="admin-active-chips">
            <div className="admin-active-chip">
                <span>
                    {text} <Link href={href} className="admin-active-chip-link">{linkText}</Link>
                </span>
                <button
                    type="button"
                    className="admin-active-chip-x"
                    onClick={() => setParams({ [param]: '' })}
                    aria-label={`Quitar filtro: ${text} ${linkText}`}
                >
                    ✕
                </button>
            </div>
        </div>
    );
}
