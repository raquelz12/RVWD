import type { ReactNode } from 'react';
import RequireSession from '../../../components/RequireSession/RequireSession';

export default function ProfileLayout({ children }: { children: ReactNode }) {
    return <RequireSession path="/profile" adminPath="/admin/dashboard">{children}</RequireSession>;
}
