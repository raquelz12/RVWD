import { Suspense } from 'react';
import { requireAdmin } from '@/lib/session';
import AdminSettingsView from './AdminSettingsView';

export default function AdminSettingsPage() {
    // Con cacheComponents, la sesión solo se conoce en runtime, así que va dentro de un Suspense
    return (
        <Suspense fallback={null}>
            <AdminSettings />
        </Suspense>
    );
}

async function AdminSettings() {
    const { fullName, email } = await requireAdmin();
    return <AdminSettingsView user={{ name: fullName, email }} />;
}
