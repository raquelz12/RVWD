import type { ReactNode } from 'react';
import RequireSession from '../../../components/RequireSession/RequireSession';

export default function FeedLayout({ children }: { children: ReactNode }) {
    return <RequireSession path="/feed">{children}</RequireSession>;
}
