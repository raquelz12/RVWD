import type { Metadata } from 'next';
import { Suspense } from 'react';
import { getPasswordChangedOn, getPreferences } from '@/lib/account';
import { requireMember } from '@/lib/session';
import SettingsView from './SettingsView';
import { NO_INDEX } from '@/lib/seo';

export const metadata: Metadata = { title: 'Ajustes', robots: NO_INDEX };

export default function SettingsPage() {
    // Con cacheComponents, la sesión solo se conoce en runtime, así que va dentro de un Suspense
    return (
        <Suspense fallback={null}>
            <Settings />
        </Suspense>
    );
}

async function Settings() {
    const { id, username, email, isAdmin } = await requireMember('/settings', '/admin/settings');
    const [preferences, passwordChangedOn] = await Promise.all([getPreferences(id), getPasswordChangedOn(id)]);
    return <SettingsView user={{ username, email, isAdmin, hasPassword: passwordChangedOn !== null, ...preferences }} />;
}
