import type { Metadata } from 'next';
import { Suspense } from 'react';
import Link from 'next/link';
import { findRecovery } from '@/lib/accountRecovery';
import RecoverLink from './RecoverLink';
import '@/styles/status-page.css';
import '@/styles/forms.css';

// El enlace lleva el token: que no se lo lleven otras webs ni los buscadores
export const metadata: Metadata = { title: 'Recupera tu cuenta', referrer: 'no-referrer', robots: { index: false } };

type SearchParams = Promise<{ token?: string | string[] }>;

/** A donde lleva el enlace del correo para recuperar una cuenta eliminada */
export default function RecoverLinkPage({ searchParams }: { searchParams: SearchParams }) {
    // Con cacheComponents, los searchParams solo se conocen en runtime, así que van dentro de un Suspense
    return (
        <main className="status-page status-page-narrow">
            <Suspense fallback={<p className="status-description" role="status">Comprobando el enlace…</p>}>
                <Recovery searchParams={searchParams} />
            </Suspense>
        </main>
    );
}

async function Recovery({ searchParams }: { searchParams: SearchParams }) {
    const { token } = await searchParams;
    const username = typeof token === 'string' ? await findRecovery(token) : null;
    if (typeof token === 'string' && username) return <RecoverLink token={token} username={username} />;
    return (
        <>
            <h1 className="page-title">Este enlace ya no vale</h1>
            <p className="status-description">Ha caducado o ya lo has usado. Si tu cuenta sigue eliminada, inicia sesión para pedir otro.</p>
            <Link href="/?login=1" className="custom-button primary status-action">Iniciar sesión</Link>
        </>
    );
}
