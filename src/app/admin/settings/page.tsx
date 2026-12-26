import { Suspense } from 'react';
import { getPasswordChangedOn } from '@/lib/account';
import { toDay } from '@/lib/dates';
import { readLegalDocs } from '@/lib/legal';
import { readNews } from '@/lib/news';
import { requireAdmin } from '@/lib/session';
import { readSiteSettings } from '@/lib/siteSettings';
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
    const [passwordChangedOn, site, news, docs] = await Promise.all([getPasswordChangedOn(id), readSiteSettings(), readNews(), readLegalDocs()]);
    return (
        <AdminSettingsView
            user={{ name: fullName, email, passwordChangedOn }}
            site={site}
            news={news}
            legalDocs={docs.map((doc) => ({ ...doc, updatedOn: toDay(new Date(doc.updatedAt)) }))}
        />
    );
}
