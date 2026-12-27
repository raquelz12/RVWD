import type { Metadata } from 'next';
import { Suspense } from 'react';
import AuthErrorContent from './AuthErrorContent';
import '@/styles/status-page.css';
import { NO_INDEX } from '@/lib/seo';

export const metadata: Metadata = { title: 'No se ha podido entrar', robots: NO_INDEX };

type SearchParams = Promise<{ error?: string | string[] }>;

/** Página a la que se vuelve si falla la entrada con Google: /auth-error?error=... */
export default function AuthErrorPage({ searchParams }: { searchParams: SearchParams }) {
    return (
        <main className="status-page status-page-narrow">
            <Suspense fallback={<p className="status-description" role="status">Un momento…</p>}>
                <AuthErrorStatus searchParams={searchParams} />
            </Suspense>
        </main>
    );
}

async function AuthErrorStatus({ searchParams }: { searchParams: SearchParams }) {
    const { error } = await searchParams;
    return <AuthErrorContent code={typeof error === 'string' ? error : ''} />;
}
