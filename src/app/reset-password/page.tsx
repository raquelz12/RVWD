import type { Metadata } from 'next';
import { Suspense } from 'react';
import { getResetToken } from '../lib/passwordReset';
import ResetPasswordForm from './ResetPasswordForm';
import '@/styles/status-page.css';
import '@/styles/forms.css';
import './reset-password.css';
import { NO_INDEX } from '@/lib/seo';

// El enlace lleva el token: que no se lo lleven otras webs ni los buscadores
export const metadata: Metadata = { title: 'Cambia tu contraseña', referrer: 'no-referrer', robots: NO_INDEX };

type SearchParams = Promise<{ token?: string | string[]; error?: string | string[] }>;

/** Página a la que se llega desde el enlace del correo de recuperar contraseña, ya comprobado por Better Auth */
export default function ResetPasswordPage({ searchParams }: { searchParams: SearchParams }) {
    // Con cacheComponents, los searchParams solo se conocen en runtime, así que van dentro de un Suspense
    return (
        <main className="status-page status-page-narrow">
            <Suspense fallback={<p className="status-description" role="status">Comprobando el enlace…</p>}>
                <ResetPasswordContent searchParams={searchParams} />
            </Suspense>
        </main>
    );
}

async function ResetPasswordContent({ searchParams }: { searchParams: SearchParams }) {
    return <ResetPasswordForm token={getResetToken(await searchParams)} />;
}
