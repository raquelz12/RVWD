import { Suspense } from 'react';
import { getPreferences } from '@/lib/account';
import { requireUser } from '@/lib/session';
import SettingsView from './SettingsView';

export default function SettingsPage() {
    // Con cacheComponents, la sesión solo se conoce en runtime, así que va dentro de un Suspense
    return (
        <Suspense fallback={null}>
            <Settings />
        </Suspense>
    );
}

async function Settings() {
    const { id, username, email } = await requireUser('/settings');
    return <SettingsView user={{ username, email, ...(await getPreferences(id)) }} />;
}
