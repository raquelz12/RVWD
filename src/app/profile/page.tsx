import { Suspense } from 'react';
import { canStoreAvatars } from '@/lib/avatars';
import { requireUser } from '@/lib/session';
import { getTopSongs } from '@/lib/topSongs';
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
    const { id, username, fullName, bio, image } = await requireUser('/profile');
    const topSongs = await getTopSongs(id);
    return (
        <ProfileView
            user={{ username: `@${username}`, name: fullName, bio, avatarUrl: image ?? '/default-avatar.svg', topSongs }}
            canChangePhoto={canStoreAvatars()}
        />
    );
}
