import type { ReactNode } from 'react';
import RequireSession from '../../../components/RequireSession/RequireSession';

export default function AdminLayout({ children }: { children: ReactNode }) {
    return <RequireSession path="/admin" admin>{children}</RequireSession>;
}
