import type { Metadata } from 'next';
import { Suspense } from 'react';
import { getVerifyStatus } from '../lib/emailVerification';
import VerifyEmailContent from './VerifyEmailContent';
import '@/styles/status-page.css';
import '@/styles/forms.css';
import './verify-email.css';
import { NO_INDEX } from '@/lib/seo';

export const metadata: Metadata = { title: 'Confirma tu email', robots: NO_INDEX };

type SearchParams = Promise<{ status?: string | string[]; error?: string | string[] }>;

/** Página a la que se llega desde el enlace del correo (al registrarse o al cambiar el email), ya comprobado por Better Auth */
export default function VerifyEmailPage({ searchParams }: { searchParams: SearchParams }) {
    // Con cacheComponents, los searchParams solo se conocen en runtime, así que van dentro de un Suspense
    return (
        <main className="status-page status-page-narrow">
            <Suspense fallback={<p className="status-description" role="status">Comprobando el enlace…</p>}>
                <VerifyEmailStatus searchParams={searchParams} />
            </Suspense>
        </main>
    );
}

async function VerifyEmailStatus({ searchParams }: { searchParams: SearchParams }) {
    return <VerifyEmailContent status={getVerifyStatus(await searchParams)} />;
}
