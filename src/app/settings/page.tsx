import { Suspense } from 'react';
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
    const { username, email } = await requireUser('/settings');
    return <SettingsView user={{ username, email }} />;
}
