import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { deletionDate } from '@/lib/accountDeletion';
import { formatDay } from '@/lib/dates';
import { requireSession } from '@/lib/session';
import RecoverAccount from './RecoverAccount';
import '@/styles/status-page.css';
import '@/styles/forms.css';
import './recover-account.css';

/** A donde llega quien inicia sesión con una cuenta que ha eliminado hace menos de 30 días */
export default function RecoverAccountPage() {
    // Con cacheComponents, la sesión solo se conoce en runtime, así que va dentro de un Suspense
    return (
        <main className="status-page status-page-narrow">
            <Suspense fallback={null}>
                <Recover />
            </Suspense>
        </main>
    );
}

async function Recover() {
    const { username, deactivatedAt } = await requireSession('/recover-account');
    if (!deactivatedAt) redirect('/feed');
    return <RecoverAccount username={username} deletedOn={formatDay(deletionDate(deactivatedAt))} />;
}
