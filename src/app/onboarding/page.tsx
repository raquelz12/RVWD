import type { Metadata } from 'next';
import { Suspense } from 'react';
import { requireNotOnboarded } from '@/lib/session';
import OnboardingView from './OnboardingView';
import { getSuggestions } from './suggestions';
import { NO_INDEX } from '@/lib/seo';

export const metadata: Metadata = { title: 'Te damos la bienvenida', robots: NO_INDEX };

export default function OnboardingPage() {
    // Con cacheComponents, la sesión solo se conoce en runtime, así que va dentro de un Suspense
    return (
        <Suspense fallback={null}>
            <Onboarding />
        </Suspense>
    );
}

async function Onboarding() {
    await requireNotOnboarded('/onboarding');
    return <OnboardingView {...await getSuggestions()} />;
}
