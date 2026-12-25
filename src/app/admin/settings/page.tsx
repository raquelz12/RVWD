import { Suspense } from 'react';
import { getPasswordChangedOn } from '@/lib/account';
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
    const { id, fullName, email } = await requireAdmin();
    return <AdminSettingsView user={{ name: fullName, email, passwordChangedOn: await getPasswordChangedOn(id) }} />;
}
