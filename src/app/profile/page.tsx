import { Suspense } from 'react';
import { canStoreAvatars } from '@/lib/avatars';
import { requireUser } from '@/lib/session';
import ProfileView from './ProfileView';

export default function ProfilePage() {
    // Con cacheComponents, la sesión solo se conoce en runtime, así que va dentro de un Suspense
    return (
        <Suspense fallback={null}>
            <Profile />
        </Suspense>
    );
}

async function Profile() {
    const { username, fullName, bio, image } = await requireUser('/profile');
    return (
        <ProfileView
            user={{ username: `@${username}`, name: fullName, bio, avatarUrl: image ?? '/default-avatar.svg' }}
            canChangePhoto={canStoreAvatars()}
        />
    );
}
