import { Suspense } from 'react';
import { getAdminPrefs, getPasswordChangedOn } from '@/lib/account';
import { DEFAULT_ADMIN_PREFS } from '@/app/lib/adminPrefs';
import { getModerationRules, getReplySettings } from '@/lib/admin/teamSettings';
import { toDay } from '@/lib/dates';
import { readLegalDocs } from '@/lib/legal';
import { readNews } from '@/lib/news';
import { requireAdmin } from '@/lib/session';
import { getSessions } from '@/lib/sessions';
import { readSiteSettings } from '@/lib/siteSettings';
import AdminSettingsView from './AdminSettingsView';
import { adminMetadata } from '@/lib/seo';

export const generateMetadata = adminMetadata('Ajustes');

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
    const [passwordChangedOn, sessions, prefs, rules, replies, site, news, docs] = await Promise.all([
        getPasswordChangedOn(id), getSessions(id), getAdminPrefs(id), getModerationRules(), getReplySettings(), readSiteSettings(), readNews(), readLegalDocs(),
    ]);
    return (
        <AdminSettingsView
            user={{ name: fullName, email, passwordChangedOn }}
            sessions={sessions}
            prefs={{ ...DEFAULT_ADMIN_PREFS, ...prefs }}
            rules={rules}
            replies={replies}
            site={site}
            news={news}
            legalDocs={docs.map((doc) => ({ ...doc, updatedOn: toDay(new Date(doc.updatedAt)) }))}
        />
    );
}
