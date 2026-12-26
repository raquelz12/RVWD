'use client';

import { Fragment } from 'react';
import Link from 'next/link';
import { useListParams } from './useListParams';

/** Páginas de un listado de admin: la primera, la última y las de alrededor. Con una sola no sale */
export default function Pagination({ page, totalPages, label }: { page: number; totalPages: number; label: string }) {
    const { hrefWith } = useListParams();
    if (totalPages <= 1) return null;
    const hrefOf = (target: number) => hrefWith({ page: target > 1 ? String(target) : '' });
    const shown = Array.from({ length: totalPages }, (_, i) => i + 1)
        .filter((n) => n === 1 || n === totalPages || Math.abs(n - page) <= 1);
    const arrow = (target: number, symbol: string, name: string) =>
        target >= 1 && target <= totalPages
            ? <Link href={hrefOf(target)} className="page-btn" aria-label={name}>{symbol}</Link>
            : <button type="button" className="page-btn" disabled aria-label={name}>{symbol}</button>;
    return (
        <nav className="admin-pagination" aria-label={label}>
            {arrow(page - 1, '‹', 'Página anterior')}
            {shown.map((n, i) => (
                <Fragment key={n}>
                    {i > 0 && n - shown[i - 1] > 1 && <span className="page-dots" aria-hidden="true">..</span>}
                    <Link
                        href={hrefOf(n)}
                        className={`page-btn ${n === page ? 'active' : ''}`}
                        aria-label={`Página ${n}`}
                        aria-current={n === page ? 'page' : undefined}
                    >
                        {n}
                    </Link>
                </Fragment>
            ))}
            {arrow(page + 1, '›', 'Página siguiente')}
        </nav>
    );
}
