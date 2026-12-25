import type { ReactNode } from 'react';
import RequireSession from '../../../components/RequireSession/RequireSession';

export default function OnboardingLayout({ children }: { children: ReactNode }) {
    return <RequireSession path="/onboarding" onboarding="pending">{children}</RequireSession>;
}
