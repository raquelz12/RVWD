import type { ReactNode } from 'react';
import RequireSession from '../../../components/RequireSession/RequireSession';

export default function NotificationsLayout({ children }: { children: ReactNode }) {
    return <RequireSession path="/notifications">{children}</RequireSession>;
}
