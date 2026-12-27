import type { ReactNode } from 'react';
import RequireSession from '../../../components/RequireSession/RequireSession';

export default function SettingsLayout({ children }: { children: ReactNode }) {
    return <RequireSession path="/settings" adminPath="/admin/settings">{children}</RequireSession>;
}
